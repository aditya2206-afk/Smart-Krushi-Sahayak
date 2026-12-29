export interface MockChatPerson {
  id: string;
  name: string;
  image: string;
  role: string;
  online: boolean;
}

export interface MockChatMessage {
  id: string;
  sender: "me" | "other";
  text?: string;
  image?: string;
  timestamp: string;
}

export interface MockConversation {
  id: string;
  personId: string;
  messages: MockChatMessage[];
  unread: number;
}

// This module is demo-only. Replace it with API-backed repositories/adapters
// when messaging endpoints and realtime delivery are available.
export const MOCK_OFFICERS: MockChatPerson[] = [
  {
    id: "officer-deshmukh",
    name: "Dr. S. K. Deshmukh",
    image: "/avatars/officer-deshmukh.svg",
    role: "Senior Krushi Adhikari",
    online: true,
  },
  {
    id: "officer-patil",
    name: "Mrs. A. V. Patil",
    image: "/avatars/officer-patil.svg",
    role: "Crop Protection Officer",
    online: false,
  },
  {
    id: "officer-jadhav",
    name: "Mr. R. M. Jadhav",
    image: "/avatars/officer-jadhav.svg",
    role: "Soil & Irrigation Officer",
    online: true,
  },
];

export const MOCK_FARMERS: MockChatPerson[] = [
  {
    id: "farmer-ramesh",
    name: "Ramesh Patil",
    image: "/avatars/farmer-ramesh.svg",
    role: "Soybean farmer",
    online: true,
  },
  {
    id: "farmer-sunita",
    name: "Sunita Shinde",
    image: "/avatars/farmer-sunita.svg",
    role: "Vegetable farmer",
    online: false,
  },
  {
    id: "farmer-vikas",
    name: "Vikas More",
    image: "/avatars/farmer-vikas.svg",
    role: "Sugarcane farmer",
    online: true,
  },
];

export const MOCK_FARMER_CONVERSATIONS: MockConversation[] = [
  {
    id: "farmer-deshmukh",
    personId: "officer-deshmukh",
    unread: 1,
    messages: [
      {
        id: "f1",
        sender: "me",
        text: "Which spray is suitable for yellowing soybean leaves?",
        timestamp: "09:12 AM",
      },
      {
        id: "f2",
        sender: "other",
        text: "Please share a clear photo of the affected leaves and nearby healthy leaves.",
        timestamp: "09:18 AM",
      },
      { id: "f3", sender: "me", text: "I will share it this morning.", timestamp: "09:21 AM" },
    ],
  },
];

export const MOCK_OFFICER_CONVERSATIONS: MockConversation[] = [
  {
    id: "officer-ramesh",
    personId: "farmer-ramesh",
    unread: 2,
    messages: [
      {
        id: "o1",
        sender: "other",
        text: "Rain is expected tomorrow. Should I still spray?",
        timestamp: "09:27 AM",
      },
      {
        id: "o2",
        sender: "me",
        text: "Please wait unless the warning is withdrawn.",
        timestamp: "09:31 AM",
      },
    ],
  },
  {
    id: "officer-sunita",
    personId: "farmer-sunita",
    unread: 1,
    messages: [
      {
        id: "o3",
        sender: "other",
        text: "Sir, I have uploaded the fruit borer photos.",
        timestamp: "Yesterday",
      },
    ],
  },
  {
    id: "officer-vikas",
    personId: "farmer-vikas",
    unread: 0,
    messages: [
      {
        id: "o4",
        sender: "me",
        text: "Continue monitoring and share an update after three days.",
        timestamp: "Mon",
      },
      {
        id: "o5",
        sender: "other",
        text: "Thank you sir, the crop is recovering.",
        timestamp: "Mon",
      },
    ],
  },
];
