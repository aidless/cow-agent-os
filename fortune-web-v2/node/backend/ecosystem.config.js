
module.exports = {
  apps: [{
    name: 'fortune-web',
    cwd: '/www/wwwroot/fortune-web-v2/backend',
    script: 'server.js',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    instances: 1,
    autorestart: true,
    max_memory_restart: '500M'
  }, {
    name: 'vedic-service',
    cwd: '/www/wwwroot/fortune-web-v2/backend/vedic',
    script: 'vedic_microservice.py',
    interpreter: 'python3',
    instances: 1,
    autorestart: true
  }, {
    name: 'qimen-service',
    cwd: '/www/wwwroot/fortune-web-v2/backend',
    script: 'qimen_microservice.py',
    interpreter: 'python3',
    instances: 1,
    autorestart: true
  }]
};

