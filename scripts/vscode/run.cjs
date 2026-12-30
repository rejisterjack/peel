// Run the same compiled extension tests with the Mocha dependency pinned by
// @vscode/test-cli. VS Code supplies the real vscode API in its extension host.
const Mocha = require(process.env.MOCHA_PATH);
exports.run = async () => {
  const tests = new Mocha({ ui: "tdd", timeout: 15000 });
  tests.addFile("/suite/extension.test.js");
  await new Promise((resolve, reject) =>
    tests.run((count) =>
      count ? reject(new Error(count + " test failures")) : resolve(),
    ),
  );
};
