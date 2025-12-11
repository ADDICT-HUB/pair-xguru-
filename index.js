const express = require('express');
const path = require('path');
const fs = require('fs');
const {
    default: makeWASocket,
    useMultiFileAuthState,
    Browsers,
    delay
} = require("@whiskeysockets/baileys");
const pino = require("pino");

// ==========================================
// 🚨 CRITICAL: EDIT YOUR PHONE NUMBER HERE (e.g., "254735403829")
const myPhoneNumber = "254735403829"; 
// ==========================================

const app = express();
// Render automatically sets the PORT environment variable
const port = process.env.PORT || 8000; 
const sessionDir = "./session_data"; 

// Define the pairing logic as a web function
async function startPairing(res) {
    if (fs.existsSync(sessionDir)) {
        fs.rmSync(sessionDir, { recursive: true, force: true });
    }

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);

    const bot = makeWASocket({
        logger: pino({ level: "silent" }),
        printQRInTerminal: false,
        browser: Browsers.macOS("Firefox"),
        auth: state
    });

    if (!state.creds.registered) {
        try {
            await delay(3000); 
            const number = myPhoneNumber.replace(/[^0-9]/g, "");
            const code = await bot.requestPairingCode(number);
            
            const formattedCode = code?.match(/.{1,4}/g)?.join("-") || code;
            
            // Send the HTML response immediately
            res.send(`
                <!DOCTYPE html>
                <html>
                <head><title>WhatsApp Pairing</title></head>
                <body>
                    <h1>✅ Pairing Code Generated</h1>
                    <p>Phone Number: <b>${number}</b></p>
                    <p>Enter this code on your WhatsApp phone (Linked Devices &gt; Link with phone number):</p>
                    <h2 style="color: green; font-size: 48px;">${formattedCode}</h2>
                    <p><b>CRITICAL:</b> Keep the Render/Host **Console** open. Your final Session ID will be logged there once linked.</p>
                </body>
                </html>
            `);

        } catch (err) {
            res.status(500).send(`<h1>❌ Error</h1><p>Could not request pairing code: ${err.message}</p>`);
            return;
        }
    } else {
         res.send('<h1>Session already registered. Restart server to re-pair.</h1>');
         return;
    }

    bot.ev.on("creds.update", saveCreds);

    bot.ev.on("connection.update", ({ connection }) => {
        if (connection === "open") {
            const creds = JSON.parse(fs.readFileSync(path.join(sessionDir, "creds.json")));
            const base64 = Buffer.from(JSON.stringify(creds)).toString("base64");
            const sessionString = `Mercedes~${base64}`;

            // This is logged to the server console, which is accessible on Render/Bot-Hosting.net
            console.log("\n=========================================");
            console.log("   🔑 COPY YOUR FINAL SESSION ID BELOW   ");
            console.log("=========================================");
            console.log(`\n${sessionString}\n`);
            console.log("=========================================");
            console.log("PASTE this string into the SESSION_ID variable on Render.");
            
            // Stop the process after logging
            setTimeout(() => process.exit(0), 10000); 
        }
    });
}

// Web route to start pairing
app.get('/pair', (req, res) => {
    startPairing(res);
});

app.get('/', (req, res) => {
    res.send('<h1>WhatsApp Session Generator</h1><p>Visit <b>/pair</b> to begin the process.</p>');
});

app.listen(port, () => {
    console.log(`Server is running on port ${port}. Visit the URL followed by /pair to 
start.`);
});
