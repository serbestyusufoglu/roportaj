import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  AppUser,
  AssistantMode,
  AssistantRequest,
  ChatMessage,
  InterviewView,
  KeyStatus,
  NewspaperData,
  Persona,
  SavedNewspaperItem,
  Story,
  StoryInput,
  TabId,
  Toast,
  ToastType,
} from '../types';
import { EMPTY_STORY_INPUT } from '../data/story';
import {
  deleteUserNewspaper,
  deleteUserStory,
  getUserNewspapers,
  getUserStories,
  saveUserNewspaper,
  saveUserStory,
} from '../services/archiveService';
import { isFirebaseConfigured, logoutUser, subscribeToAuth } from '../services/authService';
import { getEnvApiKey, getStoredApiKey } from '../services/geminiService';
import { uid } from '../utils/helpers';

export type AuthTab = 'login' | 'register';

interface AppContextValue {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;

  // API
  keyStatus: KeyStatus;
  refreshKeyStatus: () => void;
  settingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;

  // Kimlik Doğrulama & Kullanıcı Arşivi
  user: AppUser | null;
  firebaseReady: boolean;
  refreshFirebaseReady: () => void;
  authOpen: boolean;
  authTab: AuthTab;
  openAuth: (tab?: AuthTab) => void;
  closeAuth: () => void;
  logout: () => Promise<void>;
  archiveOpen: boolean;
  openArchive: () => void;
  closeArchive: () => void;
  adminOpen: boolean;
  openAdmin: () => void;
  closeAdmin: () => void;
  savedStories: Story[];
  savedNewspapers: SavedNewspaperItem[];
  saveCurrentStoryToArchive: () => Promise<void>;
  saveCurrentNewspaperToArchive: () => Promise<void>;
  loadStoryFromArchive: (item: Story) => void;
  loadNewspaperFromArchive: (item: SavedNewspaperItem) => void;
  removeStoryFromArchive: (id: string) => void;
  removeNewspaperFromArchive: (id: string) => void;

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
  newspaperImageCredit: string | null;
  setNewspaperImageCredit: (credit: string | null) => void;
  homeNonce: number;
  goHome: () => void;

  // Asistan
  assistantOpen: boolean;
  openAssistant: () => void;
  closeAssistant: () => void;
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
  const [activeTab, setActiveTab] = useState<TabId>('interview');
  const [keyStatus, setKeyStatus] = useState<KeyStatus>(computeKeyStatus);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Auth & Archive state
  const [user, setUser] = useState<AppUser | null>(null);
  const [firebaseReady, setFirebaseReady] = useState<boolean>(isFirebaseConfigured);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<AuthTab>('login');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [savedStories, setSavedStories] = useState<Story[]>([]);
  const [savedNewspapers, setSavedNewspapers] = useState<SavedNewspaperItem[]>([]);

  const [storyInput, setStoryInput] = useState<StoryInput>(EMPTY_STORY_INPUT);
  const [story, setStory] = useState<Story | null>(null);

  const [persona, setPersona] = useState<Persona | null>(null);
  const [interviewMessages, setInterviewMessages] = useState<ChatMessage[]>([]);
  const [interviewView, setInterviewView] = useState<InterviewView>('select');
  const [newspaper, setNewspaper] = useState<NewspaperData | null>(null);
  const [newspaperImage, setNewspaperImage] = useState<string | null>(null);
  const [newspaperImageCredit, setNewspaperImageCredit] = useState<string | null>(null);
  const [homeNonce, setHomeNonce] = useState(0);

  const goHome = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPersona(null);
    setInterviewMessages([]);
    setNewspaper(null);
    setNewspaperImage(null);
    setNewspaperImageCredit(null);
    setInterviewView('select');
    setHomeNonce((n) => n + 1);
  }, []);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantRequest, setAssistantRequest] = useState<AssistantRequest | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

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

  useEffect(() => {
    const unsub = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setSavedStories(getUserStories(nextUser.uid));
        setSavedNewspapers(getUserNewspapers(nextUser.uid));
      } else {
        setSavedStories([]);
        setSavedNewspapers([]);
      }
    });
    return unsub;
  }, []);

  const refreshKeyStatus = useCallback(() => setKeyStatus(computeKeyStatus()), []);
  const refreshFirebaseReady = useCallback(() => setFirebaseReady(isFirebaseConfigured()), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  const openAuth = useCallback((tab: AuthTab = 'login') => {
    setAuthTab(tab);
    setAuthOpen(true);
  }, []);
  const closeAuth = useCallback(() => setAuthOpen(false), []);

  const openArchive = useCallback(() => setArchiveOpen(true), []);
  const closeArchive = useCallback(() => setArchiveOpen(false), []);
  const openAdmin = useCallback(() => setAdminOpen(true), []);
  const closeAdmin = useCallback(() => setAdminOpen(false), []);

  const logout = useCallback(async () => {
    await logoutUser();
    setArchiveOpen(false);
    setAdminOpen(false);
    notify('Oturumunuz kapatıldı.', 'info');
  }, [notify]);

  const saveCurrentStoryToArchive = useCallback(async () => {
    if (!story) return;
    if (!user) {
      notify('Hikâyenizi arşivinize kaydetmek için lütfen giriş yapın.', 'info');
      openAuth('login');
      return;
    }
    const updated = await saveUserStory(user.uid, story);
    setSavedStories(updated);
    notify('Hikâye kişisel arşivinize kaydedildi!', 'success');
  }, [story, user, notify, openAuth]);

  const saveCurrentNewspaperToArchive = useCallback(async () => {
    if (!newspaper || !persona) return;
    if (!user) {
      notify('Gazete ekini arşivinize kaydetmek için lütfen giriş yapın.', 'info');
      openAuth('login');
      return;
    }
    const item: SavedNewspaperItem = {
      id: `${persona.id}-${slugFromHeadline(newspaper.headline)}`,
      persona,
      newspaper,
      newspaperImage,
      interviewMessages,
      createdAt: Date.now(),
    };
    const updated = await saveUserNewspaper(user.uid, item);
    setSavedNewspapers(updated);
    notify('Gazete eki kişisel arşivinize kaydedildi!', 'success');
  }, [newspaper, persona, newspaperImage, interviewMessages, user, notify, openAuth]);

  const loadStoryFromArchive = useCallback(
    (item: Story) => {
      setStory(item);
      setStoryInput(item.input);
      setActiveTab('story');
      setArchiveOpen(false);
      notify(`"${item.title}" yüklendi.`, 'info');
    },
    [notify],
  );

  const loadNewspaperFromArchive = useCallback(
    (item: SavedNewspaperItem) => {
      setPersona(item.persona);
      setNewspaper(item.newspaper);
      setNewspaperImage(item.newspaperImage);
      setInterviewMessages(item.interviewMessages);
      setInterviewView('newspaper');
      setActiveTab('interview');
      setArchiveOpen(false);
      notify(`"${item.newspaper.newspaperName}" yüklendi.`, 'info');
    },
    [notify],
  );

  const removeStoryFromArchive = useCallback(
    (id: string) => {
      if (!user) return;
      setSavedStories(deleteUserStory(user.uid, id));
      notify('Hikâye arşivden silindi.', 'info');
    },
    [user, notify],
  );

  const removeNewspaperFromArchive = useCallback(
    (id: string) => {
      if (!user) return;
      setSavedNewspapers(deleteUserNewspaper(user.uid, id));
      notify('Gazete eki arşivden silindi.', 'info');
    },
    [user, notify],
  );

  const openAssistant = useCallback(() => setAssistantOpen(true), []);
  const closeAssistant = useCallback(() => setAssistantOpen(false), []);

  const sendToAssistant = useCallback((text: string, mode: AssistantMode = 'text') => {
    setAssistantOpen(true);
    setAssistantRequest({ id: uid(), text, mode });
  }, []);
  const clearAssistantRequest = useCallback(() => setAssistantRequest(null), []);

  const value = useMemo<AppContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      keyStatus,
      refreshKeyStatus,
      settingsOpen,
      openSettings,
      closeSettings,
      user,
      firebaseReady,
      refreshFirebaseReady,
      authOpen,
      authTab,
      openAuth,
      closeAuth,
      logout,
      archiveOpen,
      openArchive,
      closeArchive,
      adminOpen,
      openAdmin,
      closeAdmin,
      savedStories,
      savedNewspapers,
      saveCurrentStoryToArchive,
      saveCurrentNewspaperToArchive,
      loadStoryFromArchive,
      loadNewspaperFromArchive,
      removeStoryFromArchive,
      removeNewspaperFromArchive,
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
      newspaperImageCredit,
      setNewspaperImageCredit,
      homeNonce,
      goHome,
      assistantOpen,
      openAssistant,
      closeAssistant,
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
      user,
      firebaseReady,
      refreshFirebaseReady,
      authOpen,
      authTab,
      openAuth,
      closeAuth,
      logout,
      archiveOpen,
      openArchive,
      closeArchive,
      adminOpen,
      openAdmin,
      closeAdmin,
      savedStories,
      savedNewspapers,
      saveCurrentStoryToArchive,
      saveCurrentNewspaperToArchive,
      loadStoryFromArchive,
      loadNewspaperFromArchive,
      removeStoryFromArchive,
      removeNewspaperFromArchive,
      storyInput,
      story,
      persona,
      interviewMessages,
      interviewView,
      newspaper,
      newspaperImage,
      newspaperImageCredit,
      homeNonce,
      goHome,
      assistantOpen,
      openAssistant,
      closeAssistant,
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

function slugFromHeadline(headline: string): string {
  return headline.toLowerCase().replace(/[^a-z0-9ğüşıöç]+/gi, '-').slice(0, 32) || uid();
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp, AppProvider içinde kullanılmalıdır.');
  return ctx;
}
