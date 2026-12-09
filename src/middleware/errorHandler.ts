
import type {
    Request,
    Response,
    NextFunction
} from "express";

export function errorHandler(
    err: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction
) {
    const error = err as {
        status?: number;
        type?: string;
    };

    // Invalid JSON
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({
            code: "INVALID_JSON",
            message: "Request body contains invalid JSON"
        });
    }

    // Preserve valid 4xx error statuses
    if (
        typeof error.status === "number" &&
        error.status >= 400 &&
        error.status <= 499
    ) {
        return res.status(error.status).json({
            code: error.status === 413
                ? "PAYLOAD_TOO_LARGE"
                : "REQUEST_ERROR",
            message: error.status === 413
                ? "Request body is too large"
                : "Your request could not be processed"
        });
    }

    // Unexpected server errors
    console.error(err);

    return res.status(500).json({
        code: "INTERNAL_SERVER_ERROR",
        message: "Something went wrong"
    });
}
