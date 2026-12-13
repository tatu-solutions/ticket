module.exports = {
  apps: [
    {
      name: 'tdesk-backend',
      script: 'src/server.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      env: {
        NODE_ENV: 'production',
        PORT: 4003
      }
    }
  ]
};
