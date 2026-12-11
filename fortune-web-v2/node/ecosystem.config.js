module.exports = {
  apps: [
    {
      name: 'taixuan-node',
      script: './backend/server.js',
      cwd: '/www/wwwroot/fortune-web-v2',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        VEDIC_URL: 'http://127.0.0.1:5001'
      }
    },
    {
      name: 'taixuan-vedic',
      script: 'python3',
      args: 'backend/vedic/vedic_microservice.py',
      cwd: '/www/wwwroot/fortune-web-v2',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '500M',
      env: {
        VEDIC_PORT: 5001,
        PYTHONUNBUFFERED: '1'
      }
    }
  ]
};
