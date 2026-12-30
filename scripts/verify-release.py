"""Local release checks. No deploy or publish steps."""
import argparse
import json
import os
from pathlib import Path
import secrets
import shutil
import signal
import socket
import subprocess as sp
import sys
import tempfile
import time

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("mode", choices=["quick", "full", "release", "performance", "all"])
mode = parser.parse_args().mode
full = mode in {"full", "all"}
release = mode in {"release", "all"}
performance = mode in {"performance", "all"}
repo = Path.cwd()
# Short paths keep nested editor/browser IPC socket names within OS limits.
out = Path(tempfile.mkdtemp(prefix="peel-verify-", dir="/tmp")).resolve()
print("Results:", out, flush=True)
tmp = out / "tmp"
src = tmp / "checkout"
src.mkdir(parents=True)
home = tmp / "home"
home.mkdir()
steps = []
commit = sp.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
print("Verifying", commit, mode, flush=True)

# Reuse package and browser caches, never the host's application profile.
cache = "Library/Caches" if sys.platform == "darwin" else ".cache"
env = dict(
    PATH=os.environ["PATH"], PUPPETEER_SKIP_DOWNLOAD="true", HOME=str(home), TMPDIR=str(tmp), CI="true", HUSKY="0",
    BUN_INSTALL_CACHE_DIR=str(Path.home() / ".bun/install/cache"),
    PLAYWRIGHT_BROWSERS_PATH=str(Path.home() / cache / "ms-playwright"),
    NEXT_TELEMETRY_DISABLED="1", TURBO_TELEMETRY_DISABLED="1",
    CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS="1", CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS="1",
    NEXTAUTH_SECRET=secrets.token_hex(32), NEXTAUTH_URL="http://localhost:18102",
    AUTH_TRUST_HOST="true", ALLOW_MEMORY_RATE_LIMIT="true", PEEL_TEST_PORT="18156",
    DATABASE_URL="postgresql://unused:unused@127.0.0.1:1/unused",
)
# Never run the disposable service on a remote Docker context.
daemon = next((p for p in [Path.home() / ".docker/run/docker.sock", Path("/var/run/docker.sock")]
               if p.is_socket()), Path("/var/run/docker.sock"))
env["DOCKER_HOST"] = "unix://" + str(daemon)
# Docker Desktop normally finds buildx under the user's home. Expose only
# the executable in our scratch profile, never Docker's credential config.
buildx = Path.home() / ".docker/cli-plugins/docker-buildx"
if release and buildx.is_file():
    plugins = home / ".docker/cli-plugins"
    plugins.mkdir(parents=True)
    (plugins / "docker-buildx").symlink_to(buildx.resolve())


def save(code):
    data = dict(mode=mode, commit=commit, exit_code=code, steps=steps)
    (out / "result.json").write_text(json.dumps(data, indent=2) + "\n")


def run(name, command, cwd="", **extra):
    """Run one gate. Always retain its combined output and exit status."""
    log = out / (name + ".log")
    print(name, flush=True)
    start = time.monotonic()
    code = 1
    with log.open("w") as f:
        try:
            process = sp.run(command, cwd=src / cwd, env={**env, **extra},
                             stdout=f, stderr=sp.STDOUT, timeout=900)
            code = process.returncode
        except (OSError, sp.TimeoutExpired) as exc:
            print(exc, file=f)
        finally:
            steps.append(dict(name=name, seconds=round(time.monotonic()-start, 3),
                              exit_code=code, log=log.name))
            save(None)
    if code:
        print(log.read_text(errors="replace")[-2000:], file=sys.stderr)
        raise SystemExit(code)
    return log


def bun(name, cwd, *args, **extra):
    run(name, ["bun", "run", *args], cwd, **extra)


def web_checks():
    password = secrets.token_hex(16)
    # Docker binds only loopback. A collision must fail before any migration.
    name = "peel-verify-" + secrets.token_hex(8)
    run("postgres", ["docker", "run", "--rm", "-d", "--name", name,
        "-p", "127.0.0.1:18132:5432", "-e", "POSTGRES_USER=peel",
        "-e", "POSTGRES_DB=peel", "-e", "POSTGRES_PASSWORD", "postgres:16-alpine"],
        POSTGRES_PASSWORD=password)
    try:
        run("postgres-ready", ["docker", "exec", name, "sh", "-ec",
            "for i in $(seq 1 60); do pg_isready -h 127.0.0.1 -U peel && exit 0; sleep 1; done; exit 1"])
        env["DATABASE_URL"] = f"postgresql://peel:{password}@127.0.0.1:18132/peel"
        run("migrations", ["bunx", "prisma", "migrate", "deploy"], "apps/web")
        bun("web-integration", "apps/web", "test", PEEL_ACCOUNT_INTEGRATION="1")
        bun("web-build", "apps/web", "build")
        with (out / "web-server.log").open("w") as log:
            with socket.socket() as probe:
                probe.bind(("127.0.0.1", 18102))
            server = sp.Popen(["node", "node_modules/next/dist/bin/next", "start",
                "--hostname", "127.0.0.1", "--port", "18102"], cwd=src / "apps/web",
                env=env, stdout=log, stderr=sp.STDOUT)
            try:
                run("web-ready", ["curl", "--silent", "--show-error", "--fail",
                    "--retry", "20", "--retry-delay", "1", "--retry-connrefused",
                    "http://127.0.0.1:18102/"])
                if server.poll() is not None:
                    raise RuntimeError("Next stopped. See web-server.log")
                run("web-e2e", ["bunx", "playwright", "test", "--reporter=list",
                    "--retries=0"], "apps/web", E2E_BASE_URL=env["NEXTAUTH_URL"])
            finally:
                server.terminate()
                server.wait(timeout=20)
        # A rejected Host can still render unauthenticated pages successfully.
        run("auth-runtime", [sys.executable, "-I", "-c",
            "import pathlib,sys; sys.exit('UntrustedHost' in pathlib.Path(sys.argv[1]).read_text())",
            out / "web-server.log"])
    finally:
        run("postgres-stop", ["docker", "stop", "--timeout", "3", name])


def browser_checks():
    ext = "apps/ext"
    bun("chrome-package", ext, "zip")
    if release:
        bun("firefox-package", ext, "zip:firefox")
        artifacts = out / "artifacts"
        artifacts.mkdir()
        version = json.loads((src / ext / "package.json").read_text())["version"]
        for target in ["chrome", "firefox", "sources"]:
            archive = src / ext / ".output" / f"peel-{version}-{target}.zip"
            run(target + "-integrity", ["unzip", "-tq", archive])
            shutil.copy2(archive, artifacts)
            if target != "sources":
                folder = archive.parent / (target + "-mv3")
                folder.rename(tmp / (target + "-original"))
                run(target + "-extract", ["unzip", "-q", archive, "-d", folder])
        bun("manifest", ext, "test:e2e")
        run("firefox-runtime", ["scripts/firefox/verify.sh"])
    run("size-budget", ["bash", "-euc",
        'size=$(du -sk .output/chrome-mv3 | cut -f1); echo "$size KiB"; test "$size" -le 8192'], ext)
    bun("chromium-runtime", "apps/web", "test:extension")
    if performance:
        run("profiler-benchmark", ["bun", "scripts/profile-benchmark.ts"])


def editor_checks():
    code = os.environ.get("VSCODE_EXECUTABLE_PATH", "/Applications/Visual Studio Code.app/Contents/MacOS/Code")
    linux_dir = os.environ.get("PEEL_VSCODE_LINUX_DIR")
    if linux_dir:
        run("editor-host", ["scripts/vscode/verify.sh"],
            PEEL_VSCODE_LINUX_DIR=str(Path(linux_dir).resolve()))
    elif Path(code).is_file():
        command = ["bun", "run", "test:vscode"]
        if sys.platform.startswith("linux"):
            command = ["xvfb-run", "-a", *command]
        run("editor-host", command, "apps/vsx", VSCODE_EXECUTABLE_PATH=code)
    else:
        reason = "Set VSCODE_EXECUTABLE_PATH to a local desktop installation"
        print("Skipped editor-host.", reason, flush=True)
        steps.append(dict(name="editor-host", seconds=0, exit_code=None, status="skipped", reason=reason))
    run("vsix-package", ["bunx", "@vscode/vsce@4.1.1", "package",
        "--no-dependencies", "--no-git-tag-version"], "apps/vsx")
    version = json.loads((src / "apps/vsx/package.json").read_text())["version"]
    archive = src / "apps/vsx" / f"fdh-vsx-{version}.vsix"
    run("vsix-integrity", ["unzip", "-tq", archive])
    shutil.copy2(archive, out / "artifacts")


def verify():
    tar = tmp / "source.tar"
    run("archive", ["git", "archive", "-o", tar, commit, "--", ".",
        ":(exclude).env*", ":(exclude)**/.env*"], repo)
    run("checkout", ["tar", "-xf", tar])
    run("install", ["bun", "install", "--frozen-lockfile", "--backend=copyfile"])
    if mode != "performance":
        for folder in ["packages/bridge-protocol", "packages/profiler-contract",
                       "packages/profiler-analyzer", "apps/ext", "apps/vsx", "apps/web"]:
            name = Path(folder).name
            bun(name + "-lint", folder, "lint", "--max-warnings=0")
            if name != "vsx":  # included in vsx test
                bun(name + "-types", folder, "compile" if name == "ext" else "check-types")
        bun("ext-unit", "apps/ext", "test", "--coverage", "--maxWorkers=4")
        run("analysis", ["bun", "test"], "packages/profiler-analyzer")
        bun("editor-unit", "apps/vsx", "test")
        if not full:
            bun("web-unit", "apps/web", "test")
    if mode != "quick":
        run("chromium-install", ["bunx", "playwright", "install", "chromium"], "apps/web")
    if release or performance:
        browser_checks()
    if release:
        editor_checks()
    if full:
        for script in ["lint", "check-types", "build"]:
            bun("mcp-" + script, "apps/mcp", script)
        run("mcp-unit", ["node", "--test", "build/tests/ToolHandler.test.js",
                         "build/tests/telemetry/ClearcutLogger.test.js",
                         "build/tests/telemetry/transformation.test.js"], "apps/mcp")
        run("mcp-version", ["node", "build/src/bin/chrome-devtools-mcp.js", "--version"], "apps/mcp")
        web_checks()


def interrupted(*_):
    raise KeyboardInterrupt


signal.signal(signal.SIGTERM, interrupted)
status = 1
try:
    verify()
    status = 0
except SystemExit as exc:
    status = exc.code
except KeyboardInterrupt:
    status = 130
finally:
    save(status)
    print("Report:", out / "result.json", flush=True)
    shutil.rmtree(tmp)
sys.exit(status)
