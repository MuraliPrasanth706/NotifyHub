import app from "./app.js"

const PORT = Number(process.env.PORT ?? 3000)

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    console.error(
        `Invalid PORT: "${process.env.PORT}". PORT must be an integer between 1 and 65535.`
    );
    process.exit(1)
}

app.listen(PORT, (error?: Error) => {
    if (error) {
        console.error("Failed to start NotifyHub:", error.message);
        process.exit(1);
    }
    console.log(`NotifyHub server running on port ${PORT}`)
});

