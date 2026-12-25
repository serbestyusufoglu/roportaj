export type TabId = 'story' | 'interview';

export type StoryGenre = 'masalsi' | 'gizem' | 'tarihi' | 'bilimkurgu' | 'cocuk';
export type StoryLength = 'kisa' | 'orta' | 'uzun';

export interface StoryInput {
  characters: string;
  place: string;
  time: string;
  plot: string;
  genre: StoryGenre;
  length: StoryLength;
}

export interface StoryResult {
  title: string;
  paragraphs: string[];
}

export interface Story extends StoryResult {
  id: string;
  input: StoryInput;
  coverImage?: string;
  createdAt: number;
}

export interface Persona {
  id: string;
  name: string;
  title: string;
  years: string;
  era: string;
  initials: string;
  description: string;
  speakingStyle: string;
  greeting: string;
  starterQuestions: string[];
  portraitPrompt: string;
  gradient: string;
  wikiTitleTr?: string;
  wikiTitleEn?: string;
  commonsQuery?: string;
  isCustom?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

export interface NewspaperData {
  newspaperName: string;
  tagline: string;
  kicker: string;
  dateLine: string;
  city: string;
  issueNumber: string;
  price: string;
  headline: string;
  subheadline: string;
  paragraphs: string[];
  pullQuote: string;
  imageCaption: string;
}

export type InterviewView = 'select' | 'studio' | 'newspaper';

export type ImageAspect = 'landscape' | 'portrait' | 'square';
export type ImageSource = 'gemini' | 'imagen' | 'pollinations';

export interface GeneratedImage {
  url: string;
  source: ImageSource;
  prompt: string;
}

export type AssistantMode = 'text' | 'image';

export interface AssistantRequest {
  id: string;
  text: string;
  mode: AssistantMode;
}

export type ToastType = 'success' | 'error' | 'info';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

export type KeyStatus = 'local' | 'env' | 'none';

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  provider: 'google' | 'password' | 'local';
}

export interface SavedNewspaperItem {
  id: string;
  persona: Persona;
  newspaper: NewspaperData;
  newspaperImage: string | null;
  interviewMessages: ChatMessage[];
  createdAt: number;
}
