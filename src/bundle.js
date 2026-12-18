const containsPath = require('contains-path');
const fs = require('fs');
const path = require('path');
const { create } = require('tar');

function cleanTmp(tmpPath) {
  try {
    fs.mkdirSync(tmpPath, { recursive: true });
  } catch (e) {
    console.log(e);
  }
  console.log('rm path', path.join(tmpPath, '*'));
  fs.readdirSync(tmpPath).forEach((entry) => {
    fs.rmSync(path.join(tmpPath, entry), { recursive: true, force: true });
  });
}

module.exports = async function createBundle(appPath, tmpPath, api) {
  console.log('tmp', tmpPath);
  cleanTmp(tmpPath);

  const bundlePath = api.resolvePath(tmpPath, 'bundle.tar.gz');
  const appDir = path.resolve(api.getBasePath(), appPath);

  if (!fs.existsSync(appDir)) {
    throw new Error(`App path does not exist: ${appDir}`);
  }

  console.log('starting archive');

  try {
    await create({
      file: bundlePath,
      onwarn(code, message, data) { console.log(code, message, data); },
      cwd: appDir,
      portable: true,
      gzip: {
        level: 9,
      },
      filter(_path) {
        if (containsPath(_path, '.git')) {
          return false;
        }
        if (containsPath(_path, 'node_modules')) {
          return false;
        }

        return true;
      },
    }, ['.']);
  } catch (err) {
    console.log('err bundling');
    console.log(err);
    throw err;
  }
};
