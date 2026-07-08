import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

export interface HCP {
  id: number;
  name: string;
  specialty: string;
  hospital: string;
  email: string;
  phone: string;
  address: string;
  preference_notes: string;
}

interface HCPState {
  list: HCP[];
  selectedId: number | null;
  loading: boolean;
  error: string | null;
}

const initialState: HCPState = {
  list: [],
  selectedId: null,
  loading: false,
  error: null,
};

const hcpSlice = createSlice({
  name: 'hcp',
  initialState,
  reducers: {
    setHcps(state, action: PayloadAction<HCP[]>) {
      state.list = action.payload;
      if (state.list.length > 0 && state.selectedId === null) {
        state.selectedId = state.list[0].id;
      }
    },
    setSelectedId(state, action: PayloadAction<number>) {
      state.selectedId = action.payload;
    },
    setLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
    },
  },
});

export const { setHcps, setSelectedId, setLoading, setError } = hcpSlice.actions;
export default hcpSlice.reducer;
