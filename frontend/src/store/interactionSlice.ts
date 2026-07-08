import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

export interface Interaction {
  id: number;
  hcp_id: number;
  interaction_type: string;
  date: string;
  discussion_topics: string[];
  products_discussed: string[];
  notes: string;
  follow_up: string;
}

export interface Task {
  id: number;
  hcp_id: number;
  title: string;
  due_date: string;
  status: string;
  notes: string;
}

export interface Product {
  id: number;
  name: string;
  category: string;
  description: string;
}

export interface ChatMessage {
  sender: 'user' | 'agent';
  text: string;
}

export interface TraceStep {
  node: string;
  tool_called: string | null;
  tool_input: Record<string, any> | null;
  tool_output: string | null;
}

export interface InteractionDraft {
  hcp_id: number;
  interaction_type: string;
  date: string;
  discussion_topics: string[];
  products_discussed: string[];
  notes: string;
  follow_up: string;
}

interface InteractionState {
  history: Interaction[];
  tasks: Task[];
  products: Product[];
  chatMessages: ChatMessage[];
  activeDraft: InteractionDraft;
  trace: TraceStep[];
  isTyping: boolean;
}

const initialDraft = (): InteractionDraft => ({
  hcp_id: 0,
  interaction_type: 'In-Person',
  date: new Date().toISOString().split('T')[0],
  discussion_topics: [],
  products_discussed: [],
  notes: '',
  follow_up: '',
});

const initialState: InteractionState = {
  history: [],
  tasks: [],
  products: [],
  chatMessages: [
    { sender: 'agent', text: "Hi! I am your AI Sales Copilot. Ask me to log a meeting, edit an existing interaction, search histories, schedule tasks, or view profile info." }
  ],
  activeDraft: initialDraft(),
  trace: [],
  isTyping: false,
};

const interactionSlice = createSlice({
  name: 'interaction',
  initialState,
  reducers: {
    setHistory(state, action: PayloadAction<Interaction[]>) {
      state.history = action.payload;
    },
    addInteraction(state, action: PayloadAction<Interaction>) {
      state.history.unshift(action.payload);
    },
    updateInteractionInList(state, action: PayloadAction<Interaction>) {
      const idx = state.history.findIndex(item => item.id === action.payload.id);
      if (idx !== -1) {
        state.history[idx] = action.payload;
      }
    },
    setTasks(state, action: PayloadAction<Task[]>) {
      state.tasks = action.payload;
    },
    addTask(state, action: PayloadAction<Task>) {
      state.tasks.unshift(action.payload);
    },
    updateTaskInList(state, action: PayloadAction<Task>) {
      const idx = state.tasks.findIndex(item => item.id === action.payload.id);
      if (idx !== -1) {
        state.tasks[idx] = action.payload;
      }
    },
    setProducts(state, action: PayloadAction<Product[]>) {
      state.products = action.payload;
    },
    addChatMessage(state, action: PayloadAction<ChatMessage>) {
      state.chatMessages.push(action.payload);
    },
    clearChatHistory(state) {
      state.chatMessages = [
        { sender: 'agent', text: "Hi! I am your AI Sales Copilot. Ask me to log a meeting, edit an existing interaction, search histories, schedule tasks, or view profile info." }
      ];
      state.trace = [];
    },
    setActiveDraft(state, action: PayloadAction<InteractionDraft>) {
      state.activeDraft = action.payload;
    },
    updateActiveDraftField(
      state,
      action: PayloadAction<{ field: keyof InteractionDraft; value: any }>
    ) {
      const { field, value } = action.payload;
      (state.activeDraft as any)[field] = value;
    },
    resetActiveDraft(state, action: PayloadAction<number>) {
      state.activeDraft = {
        ...initialDraft(),
        hcp_id: action.payload,
        date: new Date().toISOString().split('T')[0],
      };
    },
    setTrace(state, action: PayloadAction<TraceStep[]>) {
      state.trace = action.payload;
    },
    setIsTyping(state, action: PayloadAction<boolean>) {
      state.isTyping = action.payload;
    },
  },
});

export const {
  setHistory,
  addInteraction,
  updateInteractionInList,
  setTasks,
  addTask,
  updateTaskInList,
  setProducts,
  addChatMessage,
  clearChatHistory,
  setActiveDraft,
  updateActiveDraftField,
  resetActiveDraft,
  setTrace,
  setIsTyping,
} = interactionSlice.actions;

export default interactionSlice.reducer;
