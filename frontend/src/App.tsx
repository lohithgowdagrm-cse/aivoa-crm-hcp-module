import React, { useEffect, useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from './store';
import { 
  setHcps, 
  setSelectedId 
} from './store/hcpSlice';
import { 
  setHistory, 
  addInteraction, 
  updateInteractionInList,
  setTasks, 
  updateTaskInList,
  setProducts, 
  addChatMessage, 
  clearChatHistory,
  setActiveDraft, 
  updateActiveDraftField, 
  resetActiveDraft, 
  setTrace, 
  setIsTyping 
} from './store/interactionSlice';
import type { Interaction } from './store/interactionSlice';

// Import React Icons
import { 
  FaUserMd, 
  FaHospital, 
  FaStethoscope, 
  FaEnvelope, 
  FaPhoneAlt, 
  FaPaperPlane, 
  FaRobot, 
  FaClipboardList, 
  FaHistory, 
  FaCheckCircle, 
  FaPen, 
  FaSync,
  FaFileAlt,
  FaCalendarAlt
} from 'react-icons/fa';

const API_BASE = 'http://127.0.0.1:8000';

const App: React.FC = () => {
  const dispatch = useDispatch();
  
  // Redux Selectors
  const hcps = useSelector((state: RootState) => state.hcp.list);
  const selectedHcpId = useSelector((state: RootState) => state.hcp.selectedId);
  const history = useSelector((state: RootState) => state.interaction.history);
  const tasks = useSelector((state: RootState) => state.interaction.tasks);
  const products = useSelector((state: RootState) => state.interaction.products);
  const chatMessages = useSelector((state: RootState) => state.interaction.chatMessages);
  const activeDraft = useSelector((state: RootState) => state.interaction.activeDraft);
  const trace = useSelector((state: RootState) => state.interaction.trace);
  const isTyping = useSelector((state: RootState) => state.interaction.isTyping);
  
  // Local UI States
  const [activeTab, setActiveTab] = useState<'log' | 'hcps' | 'tasks'>('log');
  const [chatInput, setChatInput] = useState('');
  const [editingInteractionId, setEditingInteractionId] = useState<number | null>(null);
  const [formHighlight, setFormHighlight] = useState(false);
  const [showTracePanel, setShowTracePanel] = useState(true);
  
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  // Selected HCP profile info
  const selectedHcp = hcps.find(h => h.id === selectedHcpId);

  // Fetch initial data
  useEffect(() => {
    // 1. Fetch HCPs
    fetch(`${API_BASE}/api/hcps`)
      .then(res => res.json())
      .then(data => {
        dispatch(setHcps(data));
      })
      .catch(err => console.error("Error fetching HCPs:", err));

    // 2. Fetch Products
    fetch(`${API_BASE}/api/products`)
      .then(res => res.json())
      .then(data => {
        dispatch(setProducts(data));
      })
      .catch(err => console.error("Error fetching products:", err));
  }, [dispatch]);

  // Load interactions and tasks when active HCP changes
  useEffect(() => {
    if (selectedHcpId) {
      // Refresh interactions for this HCP
      fetch(`${API_BASE}/api/interactions`)
        .then(res => res.json())
        .then(data => {
          const filtered = data.filter((item: any) => item.hcp_id === selectedHcpId);
          dispatch(setHistory(filtered));
        })
        .catch(err => console.error("Error fetching history:", err));

      // Refresh tasks
      fetch(`${API_BASE}/api/hcps/${selectedHcpId}/tasks`)
        .then(res => res.json())
        .then(data => {
          dispatch(setTasks(data));
        })
        .catch(err => console.error("Error fetching tasks:", err));

      // Reset the active draft for this HCP
      dispatch(resetActiveDraft(selectedHcpId));
      setEditingInteractionId(null);
    }
  }, [selectedHcpId, dispatch]);

  // Scroll chat window to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isTyping]);

  // Handle click on quick-prompt chips
  const handleQuickPrompt = (promptText: string) => {
    setChatInput(promptText);
  };

  // Submit chat message to FastAPI backend
  const handleSendChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim()) return;

    const userMsg = chatInput;
    setChatInput('');

    // Add user message to state
    dispatch(addChatMessage({ sender: 'user', text: userMsg }));
    dispatch(setIsTyping(true));

    try {
      // Map previous chat message log format
      const formattedHistory = chatMessages.map(msg => ({
        sender: msg.sender,
        text: msg.text
      }));

      const response = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg,
          hcp_id: selectedHcpId,
          chat_history: formattedHistory
        })
      });

      const data = await response.json();
      
      // Update Agent responses
      dispatch(addChatMessage({ sender: 'agent', text: data.reply }));
      dispatch(setTrace(data.trace || []));
      
      // Autofill / Sync Form Draft
      if (data.updated_draft) {
        dispatch(setActiveDraft({
          hcp_id: data.updated_draft.hcp_id,
          interaction_type: data.updated_draft.interaction_type,
          date: data.updated_draft.date,
          discussion_topics: data.updated_draft.discussion_topics,
          products_discussed: data.updated_draft.products_discussed,
          notes: data.updated_draft.notes || '',
          follow_up: data.updated_draft.follow_up || ''
        }));
        
        // Trigger highlight effect on the form
        setFormHighlight(true);
        setTimeout(() => setFormHighlight(false), 2000);
      }

      // Refresh database records in the background
      if (selectedHcpId) {
        // Refresh Interactions
        const intersRes = await fetch(`${API_BASE}/api/interactions`);
        const intersData = await intersRes.json();
        const filtered = intersData.filter((item: any) => item.hcp_id === selectedHcpId);
        dispatch(setHistory(filtered));

        // Refresh Tasks
        const tasksRes = await fetch(`${API_BASE}/api/hcps/${selectedHcpId}/tasks`);
        const tasksData = await tasksRes.json();
        dispatch(setTasks(tasksData));
      }

    } catch (err) {
      console.error("Error communicating with AI agent:", err);
      dispatch(addChatMessage({ 
        sender: 'agent', 
        text: "Sorry, I encountered an error communicating with the agent server. Please make sure the FastAPI backend is running." 
      }));
    } finally {
      dispatch(setIsTyping(false));
    }
  };

  // Submit structured form manual log
  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHcpId) return;

    try {
      let response;
      if (editingInteractionId) {
        // Edit Mode
        response = await fetch(`${API_BASE}/api/interactions/${editingInteractionId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            interaction_type: activeDraft.interaction_type,
            date: activeDraft.date,
            discussion_topics: activeDraft.discussion_topics,
            products_discussed: activeDraft.products_discussed,
            notes: activeDraft.notes,
            follow_up: activeDraft.follow_up
          })
        });
        const savedInteraction = await response.json();
        dispatch(updateInteractionInList(savedInteraction));
        setEditingInteractionId(null);
        dispatch(addChatMessage({ 
          sender: 'agent', 
          text: `I've successfully updated the database record for interaction #${savedInteraction.id} with Dr. ${selectedHcp?.name.split(' ').pop()}.` 
        }));
      } else {
        // New Log Mode
        response = await fetch(`${API_BASE}/api/interactions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hcp_id: selectedHcpId,
            interaction_type: activeDraft.interaction_type,
            date: activeDraft.date,
            discussion_topics: activeDraft.discussion_topics,
            products_discussed: activeDraft.products_discussed,
            notes: activeDraft.notes,
            follow_up: activeDraft.follow_up
          })
        });
        const savedInteraction = await response.json();
        dispatch(addInteraction(savedInteraction));
        dispatch(addChatMessage({ 
          sender: 'agent', 
          text: `Saved interaction #${savedInteraction.id} to the database. The interaction list below has been updated.` 
        }));
      }

      // Reset Draft
      dispatch(resetActiveDraft(selectedHcpId));

    } catch (err) {
      console.error("Error saving form log:", err);
    }
  };

  // Handle Edit click from History Table
  const handleTriggerEdit = (item: Interaction) => {
    setEditingInteractionId(item.id);
    dispatch(setActiveDraft({
      hcp_id: item.hcp_id,
      interaction_type: item.interaction_type,
      date: item.date,
      discussion_topics: item.discussion_topics,
      products_discussed: item.products_discussed,
      notes: item.notes,
      follow_up: item.follow_up
    }));
    
    // Automatically select the HCP in case it's different
    dispatch(setSelectedId(item.hcp_id));
    
    // Smooth scroll to form
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Toggle Task Completion Status
  const handleToggleTaskStatus = async (task_id: number, currentStatus: string) => {
    try {
      const nextStatus = currentStatus === 'Completed' ? 'Pending' : 'Completed';
      const response = await fetch(`${API_BASE}/api/tasks/${task_id}/status?status=${nextStatus}`, {
        method: 'PUT'
      });
      const updatedTask = await response.json();
      dispatch(updateTaskInList(updatedTask));
      dispatch(addChatMessage({ 
        sender: 'agent', 
        text: `Task status for "${updatedTask.title}" updated to: ${nextStatus}.` 
      }));
    } catch (err) {
      console.error("Error toggling task status:", err);
    }
  };

  // Checkbox lists handlers for Form
  const handleTopicCheckbox = (topic: string) => {
    const current = activeDraft.discussion_topics;
    const next = current.includes(topic)
      ? current.filter(t => t !== topic)
      : [...current, topic];
    dispatch(updateActiveDraftField({ field: 'discussion_topics', value: next }));
  };

  const handleProductCheckbox = (product: string) => {
    const current = activeDraft.products_discussed;
    const next = current.includes(product)
      ? current.filter(p => p !== product)
      : [...current, product];
    dispatch(updateActiveDraftField({ field: 'products_discussed', value: next }));
  };

  return (
    <div className="app-container">
      {/* SIDEBAR NAVIGATION */}
      <aside style={{ backgroundColor: 'var(--bg-sidebar)', borderRight: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div style={{ padding: '24px 20px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ backgroundColor: 'var(--color-primary)', width: '32px', height: '32px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyItems: 'center', justifyContent: 'center' }}>
            <FaStethoscope style={{ color: 'white', fontSize: '18px' }} />
          </div>
          <span style={{ fontSize: '1.2rem', fontWeight: '800', letterSpacing: '-0.05em', color: 'white' }}>
            AIVO<span style={{ color: 'var(--color-secondary)' }}>CRM</span>
          </span>
        </div>

        <div style={{ padding: '20px' }}>
          <div style={{ padding: '12px', borderRadius: '10px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', gap: '10px', alignItems: 'center' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'var(--color-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: '600' }}>
              SR
            </div>
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: '600' }}>Sales Rep John</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Life Science Expert</div>
            </div>
          </div>
        </div>

        <nav style={{ flex: 1, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <button 
            className={`btn btn-outline ${activeTab === 'log' ? 'active' : ''}`}
            onClick={() => setActiveTab('log')}
            style={{ 
              justifyContent: 'flex-start', 
              background: activeTab === 'log' ? 'rgba(99, 102, 241, 0.12)' : 'transparent',
              borderColor: activeTab === 'log' ? 'var(--color-primary)' : 'transparent',
              color: activeTab === 'log' ? 'var(--text-primary)' : 'var(--text-secondary)'
            }}
          >
            <FaClipboardList /> Log Interaction
          </button>
          
          <div style={{ marginTop: '20px', padding: '0 12px 6px 12px', fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Active Database
          </div>

          <div style={{ padding: '0 8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '2px', display: 'block' }}>Select Active HCP</label>
            <select 
              value={selectedHcpId || ''} 
              onChange={(e) => dispatch(setSelectedId(Number(e.target.value)))}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '8px',
                backgroundColor: 'rgba(15, 22, 38, 0.9)',
                color: 'white',
                border: '1px solid var(--border-color)',
                outline: 'none',
                fontFamily: 'var(--font-sans)',
                fontSize: '0.85rem'
              }}
            >
              {hcps.map(h => (
                <option key={h.id} value={h.id}>{h.name} ({h.specialty})</option>
              ))}
            </select>
          </div>
        </nav>

        <div style={{ padding: '20px', borderTop: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <button 
            className="btn btn-outline" 
            onClick={() => dispatch(clearChatHistory())} 
            style={{ width: '100%', fontSize: '0.8rem', gap: '6px' }}
          >
            <FaSync /> Reset Chat
          </button>
          <div style={{ fontSize: '0.65rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            Groq Engine: Gemma2-9b-it
          </div>
        </div>
      </aside>

      {/* MAIN VIEW AREA */}
      <main className="main-content">
        {/* HCP PROFILE OVERVIEW BANNER */}
        {selectedHcp && (
          <header style={{ padding: '20px 30px', background: 'rgba(15, 22, 38, 0.4)', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '18px', alignItems: 'center' }}>
              <div style={{ width: '54px', height: '54px', borderRadius: '14px', background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-secondary) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '24px', boxShadow: '0 4px 15px rgba(6,182,212,0.2)' }}>
                <FaUserMd />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <h1 style={{ fontSize: '1.4rem', fontWeight: '700', margin: 0 }}>{selectedHcp.name}</h1>
                  <span className="badge badge-cyan">{selectedHcp.specialty}</span>
                </div>
                <div style={{ display: 'flex', gap: '15px', marginTop: '4px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><FaHospital /> {selectedHcp.hospital}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><FaEnvelope /> {selectedHcp.email}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><FaPhoneAlt /> {selectedHcp.phone}</span>
                </div>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '10px 16px', maxWidth: '380px', fontSize: '0.8rem', borderLeft: '3px solid var(--color-secondary)' }}>
              <div style={{ fontWeight: '600', color: 'var(--color-secondary)', marginBottom: '2px' }}>HCP Preferences</div>
              <div style={{ color: 'var(--text-secondary)', lineHeight: '1.3' }}>{selectedHcp.preference_notes}</div>
            </div>
          </header>
        )}

        <div style={{ padding: '30px', display: 'flex', flexDirection: 'column', gap: '30px', flex: 1 }}>
          {/* DUAL INTERACTIVE WORKSPACE (CHAT COPILOT + STRUCTURED FORM) */}
          <section style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '30px', alignItems: 'stretch' }}>
            
            {/* LEFT PANEL: CONVERSATIONAL COPILOT */}
            <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', height: '620px', overflow: 'hidden' }}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FaRobot style={{ color: 'var(--color-secondary)', fontSize: '18px' }} />
                  <span style={{ fontWeight: '600' }}>AI Sales Copilot (LangGraph Agent)</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Live trace</span>
                  <input 
                    type="checkbox" 
                    checked={showTracePanel} 
                    onChange={() => setShowTracePanel(!showTracePanel)} 
                    style={{ cursor: 'pointer' }}
                  />
                </div>
              </div>

              {/* Chat Messages */}
              <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {chatMessages.map((msg, index) => (
                  <div 
                    key={index}
                    className="animate-fade-in"
                    style={{ 
                      alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '85%',
                      display: 'flex',
                      gap: '10px'
                    }}
                  >
                    {msg.sender !== 'user' && (
                      <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: 'rgba(6, 182, 212, 0.1)', border: '1px solid rgba(6, 182, 212, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-secondary)', flexShrink: 0 }}>
                        <FaRobot style={{ fontSize: '12px' }} />
                      </div>
                    )}
                    <div>
                      <div 
                        style={{ 
                          padding: '12px 16px', 
                          borderRadius: '12px', 
                          fontSize: '0.9rem',
                          lineHeight: '1.45',
                          backgroundColor: msg.sender === 'user' ? 'var(--color-primary)' : 'rgba(255,255,255,0.04)',
                          color: 'white',
                          border: msg.sender === 'user' ? 'none' : '1px solid var(--border-color)',
                          boxShadow: msg.sender === 'user' ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                          whiteSpace: 'pre-line'
                        }}
                      >
                        {msg.text}
                      </div>
                    </div>
                  </div>
                ))}
                
                {isTyping && (
                  <div style={{ alignSelf: 'flex-start', display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: 'rgba(6, 182, 212, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-secondary)' }}>
                      <FaRobot style={{ fontSize: '12px' }} />
                    </div>
                    <div className="glass-panel" style={{ padding: '12px 20px', borderRadius: '12px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      <span className="pulse-active" style={{ padding: '0 4px' }}>•</span>
                      <span className="pulse-active" style={{ padding: '0 4px', animationDelay: '0.2s' }}>•</span>
                      <span className="pulse-active" style={{ padding: '0 4px', animationDelay: '0.4s' }}>•</span>
                      <span style={{ marginLeft: '10px', fontSize: '0.75rem', fontStyle: 'italic' }}>LangGraph executing tools...</span>
                    </div>
                  </div>
                )}
                
                <div ref={chatEndRef} />
              </div>

              {/* Quick Prompts Chips */}
              <div style={{ padding: '10px 20px', display: 'flex', gap: '8px', overflowX: 'auto', borderTop: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.1)' }}>
                <button 
                  onClick={() => handleQuickPrompt(`Log in-person meeting with Dr. Smith. We discussed CardioPlus clinical trials and side effects. Notes: She liked the trial report, wants printed cards. Follow up: send pdf next Friday`)}
                  style={{ flexShrink: 0, padding: '6px 12px', borderRadius: '14px', backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer', transition: 'var(--transition-smooth)' }}
                  className="quick-chip"
                >
                  📝 Log Interaction Tool
                </button>
                <button 
                  onClick={() => handleQuickPrompt(`Edit interaction 1 with notes: Met in doctor lounge. Jane is highly concerned with pediatric trial results.`)}
                  style={{ flexShrink: 0, padding: '6px 12px', borderRadius: '14px', backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer' }}
                  className="quick-chip"
                >
                  ✏️ Edit Interaction Tool
                </button>
                <button 
                  onClick={() => handleQuickPrompt(`Create a task: Email CardioPlus oncology patient leaflets next Thursday`)}
                  style={{ flexShrink: 0, padding: '6px 12px', borderRadius: '14px', backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer' }}
                  className="quick-chip"
                >
                  📅 Create Task Tool
                </button>
                <button 
                  onClick={() => handleQuickPrompt(`Search history for CardioPlus`)}
                  style={{ flexShrink: 0, padding: '6px 12px', borderRadius: '14px', backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer' }}
                  className="quick-chip"
                >
                  🔍 Search History Tool
                </button>
                <button 
                  onClick={() => handleQuickPrompt(`Tell me about Dr. Chen`)}
                  style={{ flexShrink: 0, padding: '6px 12px', borderRadius: '14px', backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer' }}
                  className="quick-chip"
                >
                  👤 Profile Tool
                </button>
              </div>

              {/* Chat Input */}
              <form onSubmit={handleSendChat} style={{ padding: '15px 20px', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '10px', background: 'rgba(255,255,255,0.01)' }}>
                <input 
                  type="text"
                  placeholder="Type an instruction to the agent... (e.g. 'Log call yesterday regarding CardioPlus side effects')"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  style={{ 
                    flex: 1, 
                    padding: '12px 16px', 
                    borderRadius: '8px', 
                    backgroundColor: 'rgba(15, 22, 38, 0.9)', 
                    color: 'white', 
                    border: '1px solid var(--border-color)',
                    outline: 'none',
                    fontFamily: 'var(--font-sans)',
                    fontSize: '0.9rem'
                  }}
                />
                <button type="submit" className="btn btn-primary" style={{ padding: '12px 16px', borderRadius: '8px' }}>
                  <FaPaperPlane />
                </button>
              </form>
            </div>

            {/* RIGHT PANEL: STRUCTURED INTERACTION FORM */}
            <div 
              className={`glass-panel ${formHighlight ? 'pulse-active' : ''}`} 
              style={{ 
                padding: '24px', 
                display: 'flex', 
                flexDirection: 'column', 
                height: '620px', 
                borderWidth: formHighlight ? '2px' : '1px',
                transition: 'border-color 0.2s, box-shadow 0.2s'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 style={{ fontSize: '1.2rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FaFileAlt style={{ color: 'var(--color-primary)' }} />
                  {editingInteractionId ? 'Edit Interaction Draft' : 'Structured Interaction Log'}
                </h2>
                {formHighlight && (
                  <span className="badge badge-cyan" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>Autofilled from Chat</span>
                )}
              </div>

              <form onSubmit={handleSaveForm} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '14px', overflowY: 'auto', paddingRight: '4px' }}>
                {/* Interaction Type & Date */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>Interaction Type</label>
                    <select 
                      value={activeDraft.interaction_type} 
                      onChange={(e) => dispatch(updateActiveDraftField({ field: 'interaction_type', value: e.target.value }))}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        backgroundColor: 'rgba(15, 22, 38, 0.9)',
                        color: 'white',
                        border: '1px solid var(--border-color)',
                        outline: 'none',
                        fontFamily: 'var(--font-sans)'
                      }}
                    >
                      <option value="In-Person">In-Person Meeting</option>
                      <option value="Video Call">Video Call</option>
                      <option value="Phone Call">Phone Call</option>
                      <option value="Email">Email Correspondence</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>Date</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="date" 
                        value={activeDraft.date}
                        onChange={(e) => dispatch(updateActiveDraftField({ field: 'date', value: e.target.value }))}
                        style={{
                          width: '100%',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          backgroundColor: 'rgba(15, 22, 38, 0.9)',
                          color: 'white',
                          border: '1px solid var(--border-color)',
                          outline: 'none',
                          fontFamily: 'var(--font-sans)'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Products Discussed Checkboxes */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>Products Discussed</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {products.map(p => {
                      const isChecked = activeDraft.products_discussed.includes(p.name);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleProductCheckbox(p.name)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '20px',
                            border: '1px solid',
                            borderColor: isChecked ? 'var(--color-secondary)' : 'var(--border-color)',
                            backgroundColor: isChecked ? 'rgba(6, 182, 212, 0.15)' : 'transparent',
                            color: isChecked ? '#67e8f9' : 'var(--text-secondary)',
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            transition: 'var(--transition-smooth)'
                          }}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Discussion Topics Checkboxes */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>Discussion Topics</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {["Clinical Trials", "Efficacy", "Side Effects", "Pricing", "Patient Support", "Safety"].map(topic => {
                      const isChecked = activeDraft.discussion_topics.includes(topic);
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => handleTopicCheckbox(topic)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '20px',
                            border: '1px solid',
                            borderColor: isChecked ? 'var(--color-primary)' : 'var(--border-color)',
                            backgroundColor: isChecked ? 'rgba(99, 102, 241, 0.15)' : 'transparent',
                            color: isChecked ? '#a5b4fc' : 'var(--text-secondary)',
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            transition: 'var(--transition-smooth)'
                          }}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Notes Summary */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>Discussion Summary / Notes</label>
                  <textarea
                    placeholder="Enter discussion details, questions asked by the HCP, or meeting summary..."
                    value={activeDraft.notes}
                    onChange={(e) => dispatch(updateActiveDraftField({ field: 'notes', value: e.target.value }))}
                    style={{
                      width: '100%',
                      height: '80px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      backgroundColor: 'rgba(15, 22, 38, 0.9)',
                      color: 'white',
                      border: '1px solid var(--border-color)',
                      outline: 'none',
                      fontFamily: 'var(--font-sans)',
                      fontSize: '0.85rem',
                      resize: 'none'
                    }}
                  />
                </div>

                {/* Follow Up Actions */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>Follow-up Actions</label>
                  <input
                    type="text"
                    placeholder="e.g., Send PDF clinical trial studies, follow-up call in 2 weeks..."
                    value={activeDraft.follow_up}
                    onChange={(e) => dispatch(updateActiveDraftField({ field: 'follow_up', value: e.target.value }))}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      backgroundColor: 'rgba(15, 22, 38, 0.9)',
                      color: 'white',
                      border: '1px solid var(--border-color)',
                      outline: 'none',
                      fontFamily: 'var(--font-sans)',
                      fontSize: '0.85rem'
                    }}
                  />
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', gap: '10px' }}>
                  {editingInteractionId && (
                    <button 
                      type="button" 
                      onClick={() => {
                        setEditingInteractionId(null);
                        dispatch(resetActiveDraft(selectedHcpId || 0));
                      }} 
                      className="btn btn-outline"
                      style={{ flex: 1 }}
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button type="submit" className="btn btn-primary" style={{ flex: 2, height: '44px' }}>
                    {editingInteractionId ? 'Update Interaction' : 'Save Interaction Log'}
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* LANGGRAPH LIVE EXECUTION TRACE VIEW PANEL */}
          {showTracePanel && trace.length > 0 && (
            <section className="glass-panel animate-fade-in" style={{ padding: '20px', borderLeft: '4px solid var(--color-secondary)' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'white', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <span className="pulse-active" style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--color-secondary)', display: 'inline-block' }}></span>
                LangGraph Agent Execution Monitor (Developer Trace)
              </h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                {trace.map((step, idx) => (
                  <React.Fragment key={idx}>
                    <div className="glass-panel" style={{ padding: '10px 14px', borderRadius: '8px', display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.8rem', background: step.node === 'action' ? 'rgba(6, 182, 212, 0.08)' : 'rgba(255,255,255,0.02)' }}>
                      <div>
                        <span style={{ fontWeight: '700', color: step.node === 'action' ? 'var(--color-secondary)' : 'var(--text-secondary)', marginRight: '6px' }}>
                          Node: {step.node.toUpperCase()}
                        </span>
                        {step.tool_called && (
                          <span style={{ background: 'rgba(255,255,255,0.06)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.75rem', fontFamily: 'monospace' }}>
                            Tool: {step.tool_called}( )
                          </span>
                        )}
                      </div>
                      {step.tool_input && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', borderLeft: '1px solid var(--border-color)', paddingLeft: '8px', maxHeight: '40px', overflowY: 'auto' }}>
                          {JSON.stringify(step.tool_input)}
                        </div>
                      )}
                    </div>
                    {idx < trace.length - 1 && (
                      <span style={{ color: 'var(--text-muted)' }}>➔</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </section>
          )}

          {/* LOWER SECTION: INTERACTION HISTORY TABLE & TASK LIST */}
          <section style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '30px', alignItems: 'start' }}>
            
            {/* HISTORY LIST */}
            <div className="glass-panel" style={{ padding: '24px' }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <FaHistory style={{ color: 'var(--color-secondary)' }} />
                Logged Interactions ({history.length})
              </h2>

              {history.length === 0 ? (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  No interactions logged yet for this HCP. Use the AI chat or structured form above to log one!
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                        <th style={{ padding: '12px 8px', color: 'var(--text-muted)', fontWeight: '600' }}>ID</th>
                        <th style={{ padding: '12px 8px', color: 'var(--text-muted)', fontWeight: '600' }}>Type</th>
                        <th style={{ padding: '12px 8px', color: 'var(--text-muted)', fontWeight: '600' }}>Date</th>
                        <th style={{ padding: '12px 8px', color: 'var(--text-muted)', fontWeight: '600' }}>Products / Topics</th>
                        <th style={{ padding: '12px 8px', color: 'var(--text-muted)', fontWeight: '600' }}>Summary</th>
                        <th style={{ padding: '12px 8px', color: 'var(--text-muted)', fontWeight: '600', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((item) => (
                        <tr key={item.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)', transition: 'background 0.2s' }} className="table-row-hover">
                          <td style={{ padding: '12px 8px', fontWeight: '600', color: 'var(--text-muted)' }}>#{item.id}</td>
                          <td style={{ padding: '12px 8px' }}>
                            <span className={`badge ${
                              item.interaction_type === 'In-Person' ? 'badge-primary' : 
                              item.interaction_type === 'Video Call' ? 'badge-cyan' : 'badge-green'
                            }`}>
                              {item.interaction_type}
                            </span>
                          </td>
                          <td style={{ padding: '12px 8px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{item.date}</td>
                          <td style={{ padding: '12px 8px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              <span style={{ fontSize: '0.75rem', color: '#67e8f9' }}>{item.products_discussed.join(', ')}</span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{item.discussion_topics.join(', ')}</span>
                            </div>
                          </td>
                          <td style={{ padding: '12px 8px', color: 'var(--text-secondary)', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.notes}
                            {item.follow_up && <div style={{ fontSize: '0.75rem', color: 'var(--color-primary)', marginTop: '2px', fontStyle: 'italic' }}>F/U: {item.follow_up}</div>}
                          </td>
                          <td style={{ padding: '12px 8px', textAlign: 'right' }}>
                            <button 
                              onClick={() => handleTriggerEdit(item)}
                              style={{ 
                                background: 'transparent', 
                                border: 'none', 
                                color: 'var(--color-secondary)', 
                                cursor: 'pointer', 
                                padding: '4px',
                                fontSize: '0.85rem'
                              }}
                              title="Edit Record"
                            >
                              <FaPen /> Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* TASKS LIST */}
            <div className="glass-panel" style={{ padding: '24px' }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <FaCalendarAlt style={{ color: 'var(--color-primary)' }} />
                Scheduled Follow-ups ({tasks.length})
              </h2>

              {tasks.length === 0 ? (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  No active follow-up reminders scheduled for this doctor.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {tasks.map((task) => (
                    <div 
                      key={task.id}
                      style={{ 
                        padding: '12px 16px', 
                        borderRadius: '8px', 
                        backgroundColor: task.status === 'Completed' ? 'rgba(16, 185, 129, 0.05)' : 'rgba(255,255,255,0.02)',
                        border: '1px solid',
                        borderColor: task.status === 'Completed' ? 'rgba(16, 185, 129, 0.2)' : 'var(--border-color)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        transition: 'var(--transition-smooth)'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                        <button 
                          onClick={() => handleToggleTaskStatus(task.id, task.status)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: '18px',
                            color: task.status === 'Completed' ? 'var(--success)' : 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                        >
                          <FaCheckCircle />
                        </button>
                        <div>
                          <div style={{ 
                            fontSize: '0.85rem', 
                            fontWeight: '600', 
                            textDecoration: task.status === 'Completed' ? 'line-through' : 'none',
                            color: task.status === 'Completed' ? 'var(--text-muted)' : 'var(--text-primary)'
                          }}>
                            {task.title}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                            Due: {task.due_date} {task.notes ? `• ${task.notes}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className={`badge ${task.status === 'Completed' ? 'badge-green' : 'badge-blue'}`}>
                        {task.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </section>
        </div>
      </main>
    </div>
  );
};

export default App;
