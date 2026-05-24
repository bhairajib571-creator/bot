import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { spawn } from "child_process";
import fs from "fs";

const app = express();
const PORT = 3000;

let botLogs: string[] = ["Initializing Telegram Bot Host..."];

function addLog(message: string) {
  const time = new Date().toLocaleTimeString();
  const logStr = `[${time}] ${message}`;
  console.log(logStr);
  botLogs.push(logStr);
  if (botLogs.length > 200) botLogs.shift();
}

const STATUS_FILE = path.join(process.cwd(), "bot_status.json");
const USERS_FILE = path.join(process.cwd(), "users.json");
let isBotEnabled = true;
let hasBootstrappedOnce = false;

// Initialize or read users database
let users: any[] = [];
try {
  if (fs.existsSync(USERS_FILE)) {
    users = JSON.parse(fs.readFileSync(USERS_FILE, "utf-8"));
  } else {
    fs.writeFileSync(USERS_FILE, JSON.stringify([], null, 2));
  }
} catch (e) {
  console.error("Error reading users.json database file:", e);
}

try {
  if (fs.existsSync(STATUS_FILE)) {
    const data = JSON.parse(fs.readFileSync(STATUS_FILE, "utf-8"));
    isBotEnabled = data.enabled !== false;
  } else {
    fs.writeFileSync(STATUS_FILE, JSON.stringify({ enabled: true }));
  }
} catch (e) {
  console.error("Error reading bot status file:", e);
}

let currentBotProcess: any = null;
let restartTimeout: any = null;

function startBotProcess() {
  if (!isBotEnabled) {
    addLog("❌ Bot process spawn skipped because Bot is turned OFF.");
    return;
  }

  if (restartTimeout) {
    clearTimeout(restartTimeout);
    restartTimeout = null;
  }
  if (currentBotProcess) {
    try {
      addLog("Killing existing bot process...");
      currentBotProcess.kill();
    } catch (e) {}
    currentBotProcess = null;
  }

  addLog("Starting bot.py...");
  currentBotProcess = spawn("python3", ["bot.py"], {
    env: { ...process.env, PORT: "8080" }
  });
  
  currentBotProcess.stdout?.on("data", (data: any) => {
    const lines = data.toString().split('\n').filter(Boolean);
    lines.forEach((line: string) => addLog(`[Bot] ${line}`));
  });
  
  currentBotProcess.stderr?.on("data", (data: any) => {
    const lines = data.toString().split('\n').filter(Boolean);
    lines.forEach((line: string) => {
      if (line.includes("INFO") || line.includes("WARNING")) {
        addLog(`[Bot] ${line}`);
      } else {
        addLog(`[Bot ERROR] ${line}`);
      }
    });
  });
  
  currentBotProcess.on("close", (code: number | null) => {
    if (!isBotEnabled) {
      addLog(`🚨 Bot process exited with code ${code}. Re-spawn skipped because Bot is turned OFF.`);
      return;
    }
    addLog(`🚨 Bot process exited with code ${code}. Restarting in 5 seconds...`);
    if (restartTimeout) clearTimeout(restartTimeout);
    restartTimeout = setTimeout(startBotProcess, 5000);
  });
}

function startBot() {
  if (!isBotEnabled) {
    addLog("❌ Bot is currently set to OFF. Turn it ON from the dashboard to run.");
    return;
  }

  addLog("Bootstrapping Python...");
  
  // Create a bootstrap script to make sure dependencies are met
  const bootstrapSh = `
if ! command -v pip3 &> /dev/null
then
    echo "pip3 could not be found, installing..."
    curl -sS https://bootstrap.pypa.io/get-pip.py -o get-pip.py
    python3 get-pip.py --user
    export PATH=$PATH:$HOME/.local/bin
fi
echo "Installing dependencies..."
$HOME/.local/bin/pip3 install pyTelegramBotAPI flask psutil requests || pip3 install pyTelegramBotAPI flask psutil requests --break-system-packages
  `;
  fs.writeFileSync("bootstrap.sh", bootstrapSh);
  
  const install = spawn("bash", ["bootstrap.sh"]);
  
  install.stdout?.on("data", (data) => addLog(`[bootstrap] ${data}`));
  install.stderr?.on("data", (data) => addLog(`[bootstrap warn/err] ${data}`));
  
  install.on("close", (code) => {
    addLog(`Bootstrap exited with code ${code}. Starting bot...`);
    hasBootstrappedOnce = true;
    startBotProcess();
  });
}

function handleToggleOn() {
  if (isBotEnabled) return;
  isBotEnabled = true;
  fs.writeFileSync(STATUS_FILE, JSON.stringify({ enabled: true }));
  addLog("🟢 Bot turned ON from dashboard. Initializing 24/7 operation.");
  if (hasBootstrappedOnce) {
    startBotProcess();
  } else {
    startBot();
  }
}

function handleToggleOff() {
  if (!isBotEnabled) return;
  isBotEnabled = false;
  fs.writeFileSync(STATUS_FILE, JSON.stringify({ enabled: false }));
  addLog("🔴 Bot turned OFF from dashboard. Stopping 24/7 process.");
  if (restartTimeout) {
    clearTimeout(restartTimeout);
    restartTimeout = null;
  }
  if (currentBotProcess) {
    try {
      addLog("Killing bot process...");
      currentBotProcess.kill();
    } catch (e) {}
    currentBotProcess = null;
  }
}

// Start the bot process if it's enabled on boot
startBot();

async function startServer() {
  // Support JSON request parser
  app.use(express.json());

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // User Register Endpoint
  app.post("/api/register", (req, res) => {
    const { name, phone, email, password, confirm_password } = req.body;
    
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, error: "Name, email and password are required" });
    }
    
    if (password !== confirm_password) {
      return res.status(400).json({ success: false, error: "Passwords do not match" });
    }

    const emailLower = email.toLowerCase();
    const userExists = users.some(u => u.email.toLowerCase() === emailLower);
    if (userExists) {
      return res.status(400).json({ success: false, error: "Email is already registered" });
    }

    const newUser = {
      id: Date.now().toString(),
      name,
      phone: phone || "",
      email: emailLower,
      password, // Simple plain-text for basic task application as requested
      registeredAt: new Date().toISOString()
    };

    users.push(newUser);
    try {
      fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
    } catch (e) {
      console.error("Error writing users.json database file:", e);
    }

    res.json({ success: true, user: { name: newUser.name, email: newUser.email, phone: newUser.phone } });
  });

  // User Login Endpoint
  app.post("/api/login", (req, res) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ success: false, error: "Email and password are required" });
    }

    const emailLower = email.toLowerCase();
    const matchedUser = users.find(u => u.email.toLowerCase() === emailLower && u.password === password);
    
    if (!matchedUser) {
      return res.status(400).json({ success: false, error: "ভুল ইমেইল অথবা পাসওয়ার্ড।" });
    }

    res.json({ success: true, user: { name: matchedUser.name, email: matchedUser.email, phone: matchedUser.phone } });
  });

  // Telegram authentication mock/verification and auto registration
  app.post("/api/telegram-auth", (req, res) => {
    const { user } = req.body;
    if (!user || !user.id) {
      return res.status(400).json({ success: false, error: "Invalid Telegram user data" });
    }

    // Check if telegram user is already registered in users
    const emailMock = `telegram_${user.id}@fftopbd.com`;
    let matchedUser = users.find(u => u.telegramId === user.id || u.email === emailMock);

    if (!matchedUser) {
      // Register them automatically
      matchedUser = {
        id: Date.now().toString(),
        telegramId: user.id,
        name: user.first_name + (user.last_name ? ` ${user.last_name}` : ""),
        username: user.username || "",
        phone: "",
        email: emailMock,
        password: `tg_${user.id}_pass`,
        registeredAt: new Date().toISOString()
      };
      users.push(matchedUser);
      try {
        fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
      } catch (e) {
        console.error("Error writing users.json database file:", e);
      }
    }

    res.json({ 
      success: true, 
      user: { 
        name: matchedUser.name, 
        email: matchedUser.email, 
        phone: matchedUser.phone,
        telegramId: matchedUser.telegramId,
        username: matchedUser.username
      } 
    });
  });

  app.get("/api/bot/status", (req, res) => {
    res.json({ enabled: isBotEnabled });
  });

  app.post("/api/bot/toggle", (req, res) => {
    const { enabled } = req.body;
    if (enabled === true) {
      handleToggleOn();
    } else if (enabled === false) {
      handleToggleOff();
    }
    res.json({ success: true, enabled: isBotEnabled });
  });

  app.get("/api/bot/logs", (req, res) => {
    res.json({ logs: botLogs });
  });

  app.post("/api/bot/restart", (req, res) => {
    if (!isBotEnabled) {
      return res.status(400).json({ success: false, message: "Cannot restart. Bot is currently turned OFF." });
    }
    addLog("Manual restart requested. Re-spawning bot process...");
    startBotProcess();
    res.json({ success: true, message: "Bot process restarted" });
  });

  // Vite Middleware for Frontend
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
