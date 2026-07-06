import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import type {
  ChatMessage,
  JoinPayload,
  OnlineUser,
  SendMessagePayload,
  TypingPayload,
} from './chat.types';

/**
 * ChatGateway = จุดศูนย์กลางของการทำงาน WebSocket
 *
 * หลักการ:
 * 1. client เชื่อมต่อเข้ามา -> handleConnection ทำงาน (ยังไม่มีชื่อ)
 * 2. client ส่ง event 'join' พร้อมชื่อ -> server เก็บชื่อ + ส่งประวัติแชท + อัปเดตรายชื่อ online
 * 3. client ส่ง event 'message' -> server broadcast ไปหาทุกคนแบบ real-time
 * 4. client หลุด/ปิดจอ -> handleDisconnect เอาออกจากรายชื่อ + แจ้งคนอื่น
 *
 * cors: '*' เพื่อให้ Next.js (คนละ origin/port) เชื่อมต่อได้
 */
@WebSocketGateway({
  cors: { origin: '*' },
})
export class ChatGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);

  // เก็บ user ที่ online อยู่ (key = socketId)
  private readonly users = new Map<string, OnlineUser>();

  // เก็บประวัติข้อความล่าสุด (in-memory) เพื่อส่งให้คนที่เพิ่งเข้ามา
  private readonly history: ChatMessage[] = [];
  private readonly HISTORY_LIMIT = 50;

  // ---- lifecycle: มีคนเชื่อมต่อเข้ามา ----
  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  // ---- lifecycle: มีคนหลุดการเชื่อมต่อ ----
  handleDisconnect(client: Socket) {
    const user = this.users.get(client.id);
    this.users.delete(client.id);
    this.logger.log(`Client disconnected: ${client.id}`);

    if (user) {
      // แจ้งว่ามีคนออกจากห้อง + อัปเดตรายชื่อ online
      this.server.emit('system', {
        text: `${user.username} ออกจากห้องแชทแล้ว`,
        createdAt: Date.now(),
      });
      this.broadcastUsers();
    }
  }

  // ---- event: join ห้องแชท ----
  @SubscribeMessage('join')
  handleJoin(
    @MessageBody() payload: JoinPayload,
    @ConnectedSocket() client: Socket,
  ) {
    const username = (payload?.username || '').trim().slice(0, 30);
    if (!username) {
      client.emit('error_message', { text: 'กรุณาระบุชื่อผู้ใช้' });
      return;
    }

    this.users.set(client.id, { socketId: client.id, username });
    this.logger.log(`${username} joined (${client.id})`);

    // ส่งประวัติแชทให้เฉพาะคนที่เพิ่งเข้ามา
    client.emit('history', this.history);

    // แจ้งทุกคนว่ามีคนเข้าห้อง
    this.server.emit('system', {
      text: `${username} เข้าร่วมห้องแชท`,
      createdAt: Date.now(),
    });

    this.broadcastUsers();
  }

  // ---- event: ส่งข้อความ ----
  @SubscribeMessage('message')
  handleMessage(
    @MessageBody() payload: SendMessagePayload,
    @ConnectedSocket() client: Socket,
  ) {
    const user = this.users.get(client.id);
    if (!user) {
      client.emit('error_message', { text: 'กรุณา join ห้องแชทก่อนส่งข้อความ' });
      return;
    }

    const text = (payload?.text || '').trim().slice(0, 1000);
    if (!text) return;

    const message: ChatMessage = {
      id: `${client.id}-${Date.now()}`,
      user: user.username,
      text,
      createdAt: Date.now(),
    };

    // เก็บลงประวัติ (จำกัดจำนวน)
    this.history.push(message);
    if (this.history.length > this.HISTORY_LIMIT) {
      this.history.shift();
    }

    // broadcast ไปหาทุก client ที่เชื่อมต่ออยู่ (รวมคนส่งด้วย)
    this.server.emit('message', message);
  }

  // ---- event: กำลังพิมพ์ ----
  @SubscribeMessage('typing')
  handleTyping(
    @MessageBody() payload: TypingPayload,
    @ConnectedSocket() client: Socket,
  ) {
    const user = this.users.get(client.id);
    if (!user) return;

    // ส่งให้ทุกคน "ยกเว้นตัวเอง" ว่ากำลังพิมพ์อยู่
    client.broadcast.emit('typing', {
      username: user.username,
      isTyping: !!payload?.isTyping,
    });
  }

  // ส่งรายชื่อ online ปัจจุบันให้ทุกคน
  private broadcastUsers() {
    const usernames = Array.from(this.users.values()).map((u) => u.username);
    this.server.emit('users', usernames);
  }
}
