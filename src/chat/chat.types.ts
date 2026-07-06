// ชนิดข้อมูลที่ใช้รับ-ส่งระหว่าง client กับ server ผ่าน WebSocket

export interface ChatMessage {
  id: string;
  user: string;
  text: string;
  createdAt: number; // epoch ms
}

export interface OnlineUser {
  socketId: string;
  username: string;
}

// payload ที่ client ส่งมาตอน join ห้องแชท
export interface JoinPayload {
  username: string;
}

// payload ที่ client ส่งมาตอนพิมพ์ข้อความ
export interface SendMessagePayload {
  text: string;
}

// payload แจ้งสถานะกำลังพิมพ์
export interface TypingPayload {
  isTyping: boolean;
}
