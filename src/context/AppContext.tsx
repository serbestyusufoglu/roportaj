import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type {
  AssistantMode,
  AssistantRequest,
  ChatMessage,
  InterviewView,
  KeyStatus,
  NewspaperData,
  Persona,
  Story,
  StoryInput,
  TabId,
  Toast,
  ToastType,
} from '../types';
import { EMPTY_STORY_INPUT } from '../data/story';
import { getEnvApiKey, getStoredApiKey } from '../services/geminiService';
import { uid } from '../utils/helpers';

interface AppContextValue {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;

  // API
  keyStatus: KeyStatus;
  refreshKeyStatus: () => void;
  settingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;

  // Hikâye
  storyInput: StoryInput;
  setStoryInput: React.Dispatch<React.SetStateAction<StoryInput>>;
  story: Story | null;
  setStory: React.Dispatch<React.SetStateAction<Story | null>>;

  // Röportaj
  persona: Persona | null;
  setPersona: (p: Persona | null) => void;
  interviewMessages: ChatMessage[];
  setInterviewMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  interviewView: InterviewView;
  setInterviewView: (v: InterviewView) => void;
  newspaper: NewspaperData | null;
  setNewspaper: (n: NewspaperData | null) => void;
  newspaperImage: string | null;
  setNewspaperImage: (url: string | null) => void;

  // Asistan
  assistantRequest: AssistantRequest | null;
  sendToAssistant: (text: string, mode?: AssistantMode) => void;
  clearAssistantRequest: () => void;

  // Bildirimler
  toasts: Toast[];
  notify: (message: string, type?: ToastType) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function computeKeyStatus(): KeyStatus {
  if (getStoredApiKey()) return 'local';
  if (getEnvApiKey()) return 'env';
  return 'none';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [activeTab, setActiveTab] = useState<TabId>('story');
  const [keyStatus, setKeyStatus] = useState<KeyStatus>(computeKeyStatus);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [storyInput, setStoryInput] = useState<StoryInput>(EMPTY_STORY_INPUT);
  const [story, setStory] = useState<Story | null>(null);

  const [persona, setPersona] = useState<Persona | null>(null);
  const [interviewMessages, setInterviewMessages] = useState<ChatMessage[]>([]);
  const [interviewView, setInterviewView] = useState<InterviewView>('select');
  const [newspaper, setNewspaper] = useState<NewspaperData | null>(null);
  const [newspaperImage, setNewspaperImage] = useState<string | null>(null);

  const [assistantRequest, setAssistantRequest] = useState<AssistantRequest | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const refreshKeyStatus = useCallback(() => setKeyStatus(computeKeyStatus()), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  const sendToAssistant = useCallback((text: string, mode: AssistantMode = 'text') => {
    setAssistantRequest({ id: uid(), text, mode });
  }, []);
  const clearAssistantRequest = useCallback(() => setAssistantRequest(null), []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = uid();
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => dismissToast(id), 3800);
    },
    [dismissToast],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      keyStatus,
      refreshKeyStatus,
      settingsOpen,
      openSettings,
      closeSettings,
      storyInput,
      setStoryInput,
      story,
      setStory,
      persona,
      setPersona,
      interviewMessages,
      setInterviewMessages,
      interviewView,
      setInterviewView,
      newspaper,
      setNewspaper,
      newspaperImage,
      setNewspaperImage,
      assistantRequest,
      sendToAssistant,
      clearAssistantRequest,
      toasts,
      notify,
      dismissToast,
    }),
    [
      activeTab,
      keyStatus,
      refreshKeyStatus,
      settingsOpen,
      openSettings,
      closeSettings,
      storyInput,
      story,
      persona,
      interviewMessages,
      interviewView,
      newspaper,
      newspaperImage,
      assistantRequest,
      sendToAssistant,
      clearAssistantRequest,
      toasts,
      notify,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp, AppProvider içinde kullanılmalıdır.');
  return ctx;
}
