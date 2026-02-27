import {ZodError, ZodSchema} from "zod";
import {APIGatewayProxyEvent, APIGatewayProxyResult, Context} from "aws-lambda";
import {ApiError, ValidationError} from "./errors";
import {Logger} from '@aws-lambda-powertools/logger';

/**
 * Abstract base class for handling AWS API Gateway Lambda proxy integrations with Zod schema validation.
 * Provides automatic request parsing, validation, logging, and error handling.
 *
 * @template TSchema - Zod schema type for request validation
 */

export abstract class ApiGatewayHandler<T> {
    private logger: Logger;

    /**
     * Creates a new API Gateway handler.
     *
     * @param schema - Zod schema used to validate and parse incoming API Gateway events
     * @param statusCode - HTTP status code to return on successful responses (default: 200)
     * @param headers - Extra headers to be added in the response (default: {})
     */
    constructor(private readonly schema: ZodSchema, private readonly statusCode = 200, private readonly headers = {}) {
        this.logger = new Logger({ serviceName: this.constructor.name });
        this.headers = {"Access-Control-Allow-Origin": "*", ...headers}
    }

    /**
     * Parses and validates an API Gateway event against the configured schema.
     *
     * @param event - The incoming API Gateway proxy event
     * @returns Validated and parsed request matching the schema type
     * @throws {ValidationError} When validation fails (ZodError)
     * @throws {ApiError} When parsing encounters an unexpected error
     */
    async parseEvent(event: APIGatewayProxyEvent): Promise<T> {
        try {
            const body = JSON.parse(event.body ?? '{}')
            const queryParams = event.queryStringParameters ?? {}
            const pathParams = event.pathParameters ?? {}
            return this.schema.parse({...body, ...pathParams, ...queryParams}) as T;
        } catch (e) {
            if (e instanceof ZodError) {
                throw ValidationError.fromZodError(e)
            }
            if (e instanceof SyntaxError) {
                throw ApiError.badRequest('Invalid JSON body')
            }
            throw ApiError.serverError((e as Error).message)
        }
    }

    /**
     * Processes the validated request. Must be implemented by subclasses.
     *
     * @param request - The validated request object matching the schema type
     * @param event
     * @returns Promise resolving to the response body (will be JSON stringified)
     */
    abstract handleRequest(request: T, event: APIGatewayProxyEvent): Promise<any>;

    /**
     * Lambda handler function for API Gateway proxy integration.
     * Orchestrates request parsing, validation, processing, and error handling.
     *
     * @param event - The API Gateway proxy event
     * @param context - The Lambda execution context
     * @returns API Gateway proxy result with appropriate status code and JSON body
     *
     * Error handling:
     * - ApiError with status < 500: Returns error as-is with original status code
     * - ApiError 500 or unexpected errors: Logs error and returns generic 500 response
     */
    async handle(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
        try {
            const request = await this.parseEvent(event);
            this.logger.info(`Parsed request`, {request})
            const result = await this.handleRequest(request, event);
            this.logger.info(`Processed request`, {result})
            return {
                statusCode: this.statusCode,
                body: JSON.stringify(result),
                headers: this.headers
            }
        } catch (e) {
            if (e instanceof ApiError && e.statusCode !== 500) {
                this.logger.info(`Failed to process request: [${e.statusCode}] ${e.message}`)
                return {
                    statusCode: e.statusCode,
                    body: JSON.stringify(e),
                    headers: this.headers
                } as APIGatewayProxyResult
            } else {
                this.logger.error((e as ApiError).message, e as ApiError)
                return {
                    statusCode: 500,
                    body: JSON.stringify({statusCode: 500, message: "An unexpected error occurred."}),
                    headers: this.headers
                } as APIGatewayProxyResult
            }
        }
    }

    protected getQueryParameter(parameterName: string, event: APIGatewayProxyEvent) {
        if (!event.queryStringParameters) throw ApiError.badRequest(`Missing path parameter ${parameterName}`)
        const params: Record<string, any> = {...event.queryStringParameters ?? {}}
        const key = params.keys().find((key: string) => key.toLowerCase() === parameterName.toLowerCase())
        if (!key) throw ApiError.badRequest(`Missing query string parameter ${parameterName}`)
        return params[key]
    }
}