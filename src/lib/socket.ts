import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@/types/chat";

export type ChatClientSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;

let socket: ChatClientSocket | null = null;

export function getSocket(): ChatClientSocket {
  if (!socket) {
    socket = io({
      path: "/api/socketio",
      autoConnect: false,
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
  }
  return socket;
}
