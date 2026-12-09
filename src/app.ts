import express from "express"
import { errorHandler } from "./middleware/errorHandler.js"

const app = express()

app.use(express.json())


app.get("/health", (_req, res) => {
    res.status(200).json({
        status: "OK",
        uptime: process.uptime()
    })
})

//custom 404 handler
app.use((req, res) => {
    res.status(404).json({
        code: "NOT_FOUND",
        message: `Route ${req.method} ${req.originalUrl} not found`
    })
})

// centralized error handler: must stay last
app.use(errorHandler)

export default app;
