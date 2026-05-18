module.exports = {
  apps: [
    {
      name: "modo",
      script: "dist/index.js",
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "512M",
      env_production: {
        NODE_ENV: "production",
      },
      // Auto-restart on crash
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      // Logging
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: true,
      out_file: "logs/pm2-out.log",
      error_file: "logs/pm2-error.log",
      max_size: "10M",
      // Graceful shutdown
      kill_timeout: 5000,
      listen_timeout: 10000,
    },
  ],
};
