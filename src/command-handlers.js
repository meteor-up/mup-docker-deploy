const { createHash } = require('crypto');
const { tmpdir } = require('os');
const { resolve } = require('path');
const createBundle = require('./bundle');

function tmpBuildPath(appPath, api) {
  const hash = createHash('sha256')
    .update(appPath)
    .digest('hex')
    .slice(0, 32);

  return api.resolvePath(tmpdir(), `mup-docker-deploy-${hash}`);
}

function getImagePrefix(privateRegistry) {
  if (privateRegistry && privateRegistry.imagePrefix) {
    return `${privateRegistry.imagePrefix}/`;
  }

  return '';
}

exports.setup = function setup(api, nodemiral) {
  const config = api.getConfig().app;

  if (!config) {
    console.log('error: no configs found for docker-deploy');
    process.exit(1);
  }

  const list = nodemiral.taskList('Setup for App');

  list.executeScript('Setup Envirnment', {
    script: api.resolvePath(__dirname, 'assets/setup.sh'),
    vars: {
      name: config.name,
    },
  });

  const sessions = api.getSessions(['app']);

  return api.runTaskList(list, sessions, {
    verbose: api.verbose,
  });
};

exports.bundle = function bundle(api) {
  const config = api.getConfig().app;
  const tmpPath = tmpBuildPath(config.path, api);

  return createBundle(config.path, tmpPath, api);
};

exports.push = function push(api, nodemiral) {
  const config = api.getConfig().app;
  const tmpPath = tmpBuildPath(config.path, api);
  const list = nodemiral.taskList('Pushing App');

  list.copy('Pushing app bundle to the server', {
    src: resolve(tmpPath, 'bundle.tar.gz'),
    dest: `/opt/${config.name}/tmp/bundle.tar.gz`,
    progressBar: true,
  });

  const sessions = api.getSessions(['app']);

  return api.runTaskList(list, sessions, {
    series: true,
    verbose: api.verbose,
  });
};

exports.build = function build(api, nodemiral) {
  const {
    app: appConfig,
    privateDockerRegistry,
  } = api.getConfig();
  const list = nodemiral.taskList('Building Docker Image');
  const sessions = api.getSessions(['app']);

  list.executeScript('Build Image', {
    script: api.resolvePath(__dirname, 'assets/build-image.sh'),
    vars: {
      appName: appConfig.name,
      privateRegistry: privateDockerRegistry,
      imagePrefix: getImagePrefix(privateDockerRegistry),
      imageName: appConfig.name.toLowerCase(),
    },
  });

  return api.runTaskList(list, sessions, {
    series: true,
    verbose: api.verbose,
  });
};

exports.reconfig = function reconfig(api, nodemiral) {
  const list = nodemiral.taskList('Configuring App');
  const sessions = api.getSessions(['app']);
  const {
    app: appConfig,
    privateDockerRegistry,
    servers,
    proxy,
  } = api.getConfig();
  const { env, docker = {} } = appConfig;

  const publishedPort = env.PORT || 80;
  const exposedPort = docker.imagePort || 3000;
  const proxyWithoutLoadBalancing = !!proxy && !proxy.loadBalancing;
  const publish = !appConfig.noPort && !proxyWithoutLoadBalancing;

  env.PORT = exposedPort;

  const hostVars = {};
  const startHostVars = {};
  Object.keys(appConfig.servers).forEach((key) => {
    const { host } = servers[key];
    startHostVars[host] = {};

    // Set by the proxy plugin to the server's privateIp when load balancing
    if (appConfig.servers[key].bind) {
      startHostVars[host].bind = appConfig.servers[key].bind;
    }

    if (appConfig.servers[key].volumes) {
      startHostVars[host].volumes = appConfig.servers[key].volumes;
    }

    if (appConfig.servers[key].env) {
      hostVars[host] = {
        env: {
          ...appConfig.servers[key].env,
          // We treat the PORT specially and do not pass it to the container
          PORT: exposedPort,
        },
      };
    }
  });

  list.copy('Sending Environment Variables', {
    src: api.resolvePath(__dirname, 'assets/env.list'),
    dest: `/opt/${appConfig.name}/config/env.list`,
    vars: {
      env: env || {},
      appName: appConfig.name,
    },
    hostVars,
  });

  const localImageName = `${getImagePrefix(privateDockerRegistry)}${appConfig.name.toLowerCase()}:latest`;

  list.copy('Sending Start Script', {
    src: api.resolvePath(__dirname, 'assets/start.sh'),
    dest: `/opt/${appConfig.name}/config/start.sh`,
    vars: {
      appName: appConfig.name,
      docker,
      publish,
      bind: docker.bind || '0.0.0.0',
      publishedPort,
      exposedPort,
      image: appConfig.type === 'remote-image' ? appConfig.image : localImageName,
      pullImage: appConfig.type === 'remote-image',
      volumes: appConfig.volumes,
      privateRegistry: privateDockerRegistry,
    },
    hostVars: startHostVars,
  });

  return api.runTaskList(list, sessions, {
    series: true,
    verbose: api.verbose,
  });
};

exports.start = function start(api, nodemiral) {
  const config = api.getConfig().app;
  const sessions = api.getSessions(['app']);
  const list = nodemiral.taskList('Start App');

  list.executeScript('Start App', {
    script: api.resolvePath(__dirname, 'assets/run-start.sh'),
    vars: {
      appName: config.name,
    },
  });

  return api.runTaskList(list, sessions, {
    verbose: api.verbose,
  });
};

exports.stop = function stop(api, nodemiral) {
  const appConfig = api.getConfig().app;
  const sessions = api.getSessions(['app']);
  const list = nodemiral.taskList('Stop App');

  list.executeScript('Stop App', {
    script: api.resolvePath(__dirname, 'assets/stop.sh'),
    vars: {
      appName: appConfig.name,
    },
  });

  return api.runTaskList(list, sessions, { verbose: api.verbose });
};

exports.deploy = async function deploy(api) {
  const { type } = api.getConfig().app;

  if (type !== 'remote-image') {
    await api.runCommand('docker-deploy.bundle')
      .then(() => api.runCommand('docker-deploy.push'))
      .then(() => api.runCommand('docker-deploy.build'));
  }

  await api.runCommand('docker-deploy.reconfig');
  await api.runCommand('docker-deploy.start');
};

exports.logs = function logs(api) {
  const config = api.getConfig().app;
  const args = api.getArgs();
  const sessions = api.getSessions(['app']);

  if (args[0] === 'docker-deploy') {
    args.shift();
  }

  return api.getDockerLogs(config.name, sessions, args);
};
