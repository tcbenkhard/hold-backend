import {ZodError, ZodIssue} from "zod";

export class ApiError extends Error {
    constructor(public readonly message: string, public readonly statusCode: number) {
        super(message);
    }

    static notFound(message: string) {
        return new ApiError(message, 404);
    }

    static badRequest(message: string) {
        return new ApiError(message, 400);
    }

    static serverError(message: string) {
        return new ApiError(message, 500);
    }

    toJSON() {
        return {
            statusCode: this.statusCode,
            message: this.message
        };
    }
}

export class ValidationError extends ApiError {
    constructor(public readonly message: string, readonly details: ZodIssue[]) {
        super(message, 400);
    }

    static fromZodError(error: ZodError) {
        return new ValidationError(error.message, error.issues);
    }

    toJSON() {
        return {
            statusCode: this.statusCode,
            message: this.message,
            details: this.details
        };
    }
}



