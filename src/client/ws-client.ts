import {DocumentClient} from "aws-sdk/clients/dynamodb";

export class WsClient {
    private static readonly SECONDS_PER_HOUR = 3600;
    private readonly docClient: DocumentClient;
    private readonly tableName: string;

    constructor(client: DocumentClient) {
        this.docClient = client
        this.tableName = process.env.WS_TABLE_NAME || 'holds-ws';
    }

    async storeConnection(boardId: string, connectionId: string, name: string) {
        await Promise.all([
            this.docClient.put({
                TableName: this.tableName,
                Item: {
                    primary: `board#${boardId}`,
                    secondary: `client#${connectionId}`,
                    createdOn: new Date().toISOString(),
                    ttl: Math.floor(Date.now() / 1000) + WsClient.SECONDS_PER_HOUR,
                    name: name,
                }
            }).promise(),
            this.docClient.put({
                TableName: this.tableName,
                Item: {
                    primary: `client#${connectionId}`,
                    secondary: `board#${boardId}`,
                    createdOn: new Date().toISOString(),
                    ttl: Math.floor(Date.now() / 1000) + WsClient.SECONDS_PER_HOUR,
                    name: name,
                }
            }).promise()
        ])
    }

    async getConnections(boardId: string): Promise<Record<string, string>[]> {
        const result = await this.docClient.query({
            TableName: this.tableName,
            KeyConditionExpression: "#pk = :boardId AND begins_with(#sk, :prefix)",
            ExpressionAttributeNames: {
                "#pk": "primary",
                "#sk": "secondary",
            },
            ExpressionAttributeValues: {
                ":boardId": `board#${boardId}`,
                ":prefix": "client#"
            }
        }).promise()

        console.log('Query result: ', result)

        return result.Items?.map(item => ({
                connectionId: item.secondary.replace("client#", ""),
                name: item.name,
            })) ?? []
    }

    async getConnectionForClient(connectionId: string): Promise<Record<string, string>[]> {
        const result = await this.docClient.query({
            TableName: this.tableName,
            KeyConditionExpression: "#pk = :connectionId AND begins_with(#sk, :prefix)",
            ExpressionAttributeNames: {
                "#pk": "primary",
                "#sk": "secondary",
            },
            ExpressionAttributeValues: {
                ":connectionId": `client#${connectionId}`,
                ":prefix": "board#"
            }
        }).promise()
        return result.Items?.map(item => ({connectionId: item.primary.replace("client#", ""), boardId: item.secondary.replace("board#", ""), name: item.name})) ?? []
    }

    async removeConnections(connectionId: string) {
        const allSessions = await this.docClient.query({
            TableName: this.tableName,
            KeyConditionExpression: "#pk = :connectionId AND begins_with(#sk, :prefix)",
            ExpressionAttributeNames: {
                "#pk": "primary",
                "#sk": "secondary",
            },
            ExpressionAttributeValues: {
                ":connectionId": `client#${connectionId}`,
                ":prefix": "board#"
            }
        }).promise();
        const deleteRequests = allSessions.Items?.map(item => ({
            DeleteRequest: {
                Key: {
                    primary: item.primary,
                    secondary: item.secondary
                }
            }
        })) ?? [];
        const deleteReverseRequests = allSessions.Items?.map(item => ({
            DeleteRequest: {
                Key: {
                    primary: item.secondary,
                    secondary: item.primary
                }
            }
        })) ?? []
        const items = [...deleteRequests, ...deleteReverseRequests]
        if (items.length === 0) return;
        const requestItems: Record<string, any> = {}
        requestItems[this.tableName] = items
        await this.docClient.batchWrite({
            RequestItems: requestItems
        }).promise();
    }

}
