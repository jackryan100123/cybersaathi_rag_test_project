import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// API Configuration
// Platform-specific URL handling
// IMPORTANT: When using Expo with --tunnel, the web app is served over HTTPS
// Browsers block HTTPS pages from accessing HTTP localhost (Private Network Access)
// Solution: Run Expo without tunnel for web: `npm run dev` (not `npm run dev:tunnel`)
const getApiBaseUrl = (): string => {
  // Check if running on web
  if (Platform.OS === 'web') {
    // For web development:
    // - If using tunnel (HTTPS): Browsers will block HTTP localhost
    //   Solution: Run `npm run dev` (without --tunnel) to serve over HTTP
    // - If using localhost (HTTP): Use http://localhost:5000
    // Note: When served over HTTP (no tunnel), localhost works fine
    return 'http://localhost:5000';
  }
  
  // For native (iOS/Android), use network IP
  // This is your computer's IP address on the local network
  // Make sure mobile device is on the same Wi-Fi network
  // Tunnel works fine for native apps since they can access network IPs
  return 'http://10.11.40.43:5000';
  
  // Alternative IPs (uncomment if needed):
  // WSL IP (only for Windows/WSL testing):
  // return 'http://172.24.128.1:5000';
  // Production:
  // return 'https://cybersaathi.info';
};

const API_BASE_URL = getApiBaseUrl();

// Debug: Log the API URL being used
console.log('🔧 API Configuration:', {
  platform: Platform.OS,
  apiBaseUrl: API_BASE_URL,
  timestamp: new Date().toISOString(),
});

// Add timeout and better error handling
const TIMEOUT_MS = 10000; // 10 seconds (default)
const CHAT_TIMEOUT_MS = 60000; // 60 seconds for chat (RAG can take longer)

// Create fetch with timeout
const fetchWithTimeout = async (
  url: string,
  options: RequestInit = {},
  timeout: number = TIMEOUT_MS
) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
};

// Types
export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatSource {
  source: string;
  title?: string;
  similarity?: number;
  chunkIndex?: number;
}

export interface ChatResponse {
  success: boolean;
  response: string;
  error?: string;
  // RAG-specific fields (from /chat_v2 endpoint)
  sources?: ChatSource[];
  language?: string;
  usedLlmMode?: string;
  metadata?: {
    retrievedDocsCount?: number;
    promptLength?: number;
    model?: string;
  };
}

export interface NewsArticle {
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  source: string;
  category?: string;
}

export interface NewsResponse {
  success: boolean;
  articles: NewsArticle[];
  error?: string;
}

// Booklets
export interface Booklet {
  id: string;
  title: string;
  filename?: string;
  fileUrl: string;
  size: string;
}

export interface BookletsResponse {
  success: boolean;
  booklets: Booklet[];
  error?: string;
}

export interface UrlScanResult {
  url: string;
  status: string;
  riskLevel: 'safe' | 'suspicious' | 'dangerous' | 'unknown';
  threats: string[];
  scanTime: string;
  details: {
    malicious: number;
    suspicious: number;
    harmless: number;
    undetected: number;
  };
}

export interface UrlScanResponse {
  success: boolean;
  result?: UrlScanResult;
  error?: string;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
  services: {
    ai: boolean;
    urlScanner: boolean;
    news: boolean;
  };
}

// Error handling utilities
export class ApiError extends Error {
  constructor(message: string, public status?: number, public code?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export const handleApiError = (error: any): ApiError => {
  console.log('API Error Details:', error); // Debug logging

  if (error.name === 'AbortError' || error.message?.includes('aborted')) {
    return new ApiError(
      'Request timed out. The server may be taking too long to respond. Please try again.',
      408,
      'TIMEOUT_ERROR'
    );
  } else if (error.response) {
    // Axios-style error (if using axios in future)
    return new ApiError(
      error.response.data?.message || error.response.data?.error || 'Server error',
      error.response.status,
      error.response.data?.code
    );
  } else if (error.request) {
    return new ApiError(
      'Cannot connect to server. Please check your connection and ensure backend is running.',
      0,
      'NETWORK_ERROR'
    );
  } else if (
    error.message?.includes('Network request failed') ||
    error.message?.includes('Failed to fetch') ||
    error.message?.includes('NetworkError') ||
    error.message?.includes('Mixed Content')
  ) {
    const platformHint = Platform.OS === 'web' 
      ? '\n• For web: Mixed content (HTTPS -> HTTP) may be blocked. Try using http://localhost:5000 if on same machine, or configure backend for HTTPS.'
      : '\n• For mobile: Make sure you are connected to the same Wi-Fi network as the backend server';
    
    return new ApiError(
      'Network connection failed. Make sure:\n• The backend server is running on ' +
        API_BASE_URL +
        '\n• CORS is properly configured on the backend' +
        platformHint,
      0,
      'NETWORK_ERROR'
    );
  } else if (error.message?.includes('CORS')) {
    return new ApiError(
      'CORS error: The backend server needs to allow requests from this app. Please check backend CORS configuration.',
      0,
      'CORS_ERROR'
    );
  } else {
    return new ApiError(
      error.message || 'Unknown error occurred',
      0,
      'UNKNOWN_ERROR'
    );
  }
};

// API Functions
export const api = {
  // Health check
  async getHealth(): Promise<HealthResponse> {
    try {
      console.log('Attempting to connect to:', `${API_BASE_URL}/health`);

      const response = await fetchWithTimeout(`${API_BASE_URL}/health`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      });

      console.log('Health check response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new ApiError(
          errorData.error || 'Failed to get health status from backend',
          response.status
        );
      }
      const data = await response.json();
      console.log('Health check successful:', data);
      return data;
    } catch (error) {
      console.error('Health check failed:', error);
      throw handleApiError(error);
    }
  },

  // AI Chat (using /chat_v2 endpoint with RAG)
  async sendChatMessage(messages: Message[]): Promise<ChatResponse> {
    try {
      console.log('Sending chat message to:', `${API_BASE_URL}/chat_v2`);
      console.log('Messages count:', messages.length);

      const response = await fetchWithTimeout(
        `${API_BASE_URL}/chat_v2`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ messages }),
        },
        CHAT_TIMEOUT_MS // Use longer timeout for chat requests
      );

      console.log('Chat response status:', response.status);

      if (!response.ok) {
        // Try to get error details
        let errorData: any = {};
        try {
          const text = await response.text();
          errorData = text ? JSON.parse(text) : {};
        } catch (e) {
          console.warn('Could not parse error response:', e);
        }

        const errorMessage =
          errorData.error ||
          errorData.message ||
          `Server returned ${response.status}: ${response.statusText}`;

        throw new ApiError(errorMessage, response.status);
      }

      const data = await response.json();
      console.log('Chat message successful');
      console.log('Response data:', {
        success: data.success,
        hasResponse: !!data.response,
        sourcesCount: data.sources?.length || 0,
        language: data.language,
        llmMode: data.usedLlmMode,
      });

      // Return full response including RAG metadata
      return {
        success: data.success ?? true,
        response: data.response || '',
        error: data.error,
        sources: data.sources,
        language: data.language,
        usedLlmMode: data.usedLlmMode,
        metadata: data.metadata,
      };
    } catch (error: any) {
      console.error('Chat message failed:', error);
      console.error('Error details:', {
        name: error.name,
        message: error.message,
        status: error.status,
        code: error.code,
      });

      // Handle CORS errors specifically
      if (
        error.message?.includes('CORS') ||
        error.message?.includes('Failed to fetch') ||
        error.name === 'TypeError'
      ) {
        throw new ApiError(
          'CORS error: Make sure the backend server is running and CORS is properly configured. Check that you are using the correct IP address.',
          0,
          'CORS_ERROR'
        );
      }

      throw handleApiError(error);
    }
  },

  // Get cybersecurity news
  async getNews(): Promise<NewsResponse> {
    try {
      console.log('Fetching news from:', `${API_BASE_URL}/news`);

      const response = await fetchWithTimeout(`${API_BASE_URL}/news`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      });

      console.log('News response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new ApiError(
          errorData.error || 'Failed to get news from backend',
          response.status
        );
      }
      const data = await response.json();
      console.log(
        'News fetch successful, articles count:',
        data.articles?.length || 0
      );
      return data;
    } catch (error) {
      console.error('News fetch failed:', error);
      throw handleApiError(error);
    }
  },

  // Get booklets list
  async getBooklets(): Promise<BookletsResponse> {
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/booklets`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new ApiError(
          errorData.error || 'Failed to get booklets from backend',
          response.status
        );
      }

      const data = await response.json();
      return data;
    } catch (error) {
      throw handleApiError(error);
    }
  },

  // Scan URL
  async scanUrl(url: string): Promise<UrlScanResponse> {
    try {
      console.log('Scanning URL via:', `${API_BASE_URL}/scan-url`);

      const response = await fetchWithTimeout(`${API_BASE_URL}/scan-url`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ url }),
      });

      console.log('URL scan response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new ApiError(
          errorData.error || 'Failed to scan URL',
          response.status
        );
      }
      const data = await response.json();
      console.log('URL scan successful');
      return data;
    } catch (error) {
      console.error('URL scan failed:', error);
      throw handleApiError(error);
    }
  },

  // Transcribe audio
  async transcribeAudio(
    fileUri: string
  ): Promise<{ success: boolean; text?: string; error?: string }> {
    try {
      console.log('Transcribing audio from:', fileUri);

      const formData = new FormData();
      formData.append('audio', {
        uri: fileUri,
        name: 'audio.m4a',
        type: 'audio/m4a',
      } as any);

      const response = await fetchWithTimeout(`${API_BASE_URL}/transcribe`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
        },
        body: formData,
      });

      console.log('Transcription response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new ApiError(
          errorData.error || 'Failed to transcribe audio',
          response.status
        );
      }

      const data = await response.json();
      console.log('Transcription successful');
      return {
        success: data.success,
        text: data.text,
        error: data.error,
      };
    } catch (error: any) {
      console.error('Transcription failed:', error);
      // Temporary fallback for development
      if (error.message?.includes('Network') || error.status === 0) {
        return {
          success: true,
          text: 'Sample transcribed text for testing',
        };
      }
      throw handleApiError(error);
    }
  },
};

// Utility functions
export const formatUrlForScan = (input: string): string | null => {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const matches = input.match(urlRegex);
  return matches ? matches[0] : null;
};

export const isUrlScanRequest = (input: string): boolean => {
  const urlScanKeywords = [
    'scan url',
    'check url',
    'check website',
    'scan website',
    'is this site safe',
    'website safety',
    'url safety',
  ];
  return urlScanKeywords.some((keyword) =>
    input.toLowerCase().includes(keyword)
  );
};

// Test connection function
export const testConnection = async (): Promise<boolean> => {
  try {
    await api.getHealth();
    return true;
  } catch (error) {
    console.error('Connection test failed:', error);
    return false;
  }
};

export default api;
