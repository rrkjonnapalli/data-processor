// src/interfaces/db.interface.ts
import { ConnectionInterface, ServerConfig } from "./connection.interface";

export type DBConfig = {
	id: string;
	name: string;
};

export type DBClientConfig = {
	clientId: string;
	config: ServerConfig;
	connections?: DBConfig[];
};

export interface DBClient extends ConnectionInterface {
	config: DBConfig[];
};

export interface DBInterface {
	create: (db: any, data: any, opts: any) => Promise<any>;
	read: (db: any, query: any, opts: any) => Promise<any>;
	remove: (db: any, query: any, opts: any) => Promise<any>;
	update: (db: any, query: any, data: any, opts: any) => Promise<any>;
	count: (db: any, query: any, opts: any) => Promise<number>;
}
