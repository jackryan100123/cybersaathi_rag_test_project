import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Dimensions,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Audio } from 'expo-av';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';
import { GradientCard } from '@/components/GradientCard';
import api, { formatUrlForScan, isUrlScanRequest } from '@/services/api';

interface Message {
  id: string;
  content: string;
  sender: 'user' | 'bot';
  timestamp: Date;
  type?: 'text' | 'url-scan' | 'emergency' | 'info';
}

const { width } = Dimensions.get('window');

export default function ChatScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      content:
        "Hello! I'm CyberSaathi, your AI-powered cybersecurity assistant. I'm here to help you stay safe online.\n\nI can assist you with:\n• Reporting cyber crimes\n• Providing security tips\n• Emergency cyber help\n\nHow can I help protect you today?",
      sender: 'bot',
      timestamp: new Date(),
      type: 'info',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [isRecording, setIsRecording] = useState(false);

  const scrollViewRef = useRef<ScrollView>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);

  useEffect(() => {
    checkApiConnection();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
    return () => clearTimeout(t);
  }, [messages, isTyping]);

  const checkApiConnection = async () => {
    try {
      await api.getHealth();
      setIsConnected(true);
    } catch (e) {
      setIsConnected(false);
      console.error('API Connection failed:', e);
    }
  };

  const generateUniqueId = () =>
    `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Convert UI messages to server messages (user-first, no info bubbles, keep last 20)
  type ApiMsg = { role: 'user' | 'assistant'; content: string };
  const toApiHistory = (msgs: Message[]): ApiMsg[] => {
    const cleaned = msgs.filter(
      (m) => m.content.trim() !== '' && m.type !== 'info'
    );
    const recent = cleaned.slice(-20);
    const mapped = recent.map<ApiMsg>((m) => ({
      role: m.sender === 'bot' ? 'assistant' : 'user',
      content: m.content,
    }));
    const firstUser = mapped.findIndex((m) => m.role === 'user');
    return firstUser <= 0 ? mapped : mapped.slice(firstUser);
  };

  // URL Scan
  const scanUrl = async (url: string) => {
    try {
      setMessages((p) => [
        ...p,
        {
          id: generateUniqueId(),
          content: `🔍 **Scanning URL**: ${url}\n\n⏳ Analyzing website for potential threats...\nThis may take up to 30 seconds.`,
          sender: 'bot',
          timestamp: new Date(),
          type: 'info',
        },
      ]);

      const res = await api.scanUrl(url);
      if (res.success && res.result) {
        const r = res.result;
        const emoji =
          r.riskLevel === 'dangerous'
            ? '🚨'
            : r.riskLevel === 'suspicious'
            ? '⚠️'
            : r.riskLevel === 'safe'
            ? '✅'
            : '❓';
        const sentence =
          r.riskLevel === 'dangerous'
            ? 'This URL has been flagged as dangerous!'
            : r.riskLevel === 'suspicious'
            ? 'This URL appears suspicious. Exercise caution.'
            : r.riskLevel === 'safe'
            ? 'This URL appears to be safe.'
            : 'Unable to determine risk level.';

        const content = `${emoji} **Security Scan Results**

🔗 **URL**: ${url}
🛡️ **Risk Level**: ${r.riskLevel.toUpperCase()}
📊 **Assessment**: ${sentence}

**Detection Details**:
• Malicious: ${r.details.malicious}
• Suspicious: ${r.details.suspicious}
• Safe: ${r.details.harmless}
• Unrated: ${r.details.undetected}

⏱️ **Scan Time**: ${new Date(r.scanTime).toLocaleTimeString()}

${
  r.riskLevel === 'dangerous'
    ? '\n🚨 **WARNING**: Do not visit this website! It may contain malware or be used for phishing.'
    : r.riskLevel === 'suspicious'
    ? '\n⚠️ **CAUTION**: Be very careful if you choose to visit this website.'
    : '\n✅ **RECOMMENDATION**: While this URL appears safe, always be cautious with personal information.'
}`;

        setMessages((p) => [
          ...p,
          {
            id: generateUniqueId(),
            content,
            sender: 'bot',
            timestamp: new Date(),
            type: 'url-scan',
          },
        ]);
      } else {
        throw new Error(res.error || 'Failed to scan URL');
      }
    } catch (err: any) {
      console.error('URL Scan Error:', err);
      setMessages((p) => [
        ...p,
        {
          id: generateUniqueId(),
          content: `⚠️ **Scan Error**: ${
            err?.message || 'Failed to scan URL'
          }\n\nPlease ensure:\n• The URL is valid and accessible\n• You have an internet connection\n• Try again in a few moments`,
          sender: 'bot',
          timestamp: new Date(),
        },
      ]);
    }
  };

  // Chat send
  const handleSend = async () => {
    if (!inputText.trim()) return;

    const userMsg: Message = {
      id: generateUniqueId(),
      content: inputText,
      sender: 'user',
      timestamp: new Date(),
      type: 'text',
    };
    setMessages((p) => [...p, userMsg]);

    const current = inputText;
    setInputText('');
    setIsTyping(true);

    // URL scan?
    if (isUrlScanRequest(current)) {
      const url = formatUrlForScan(current);
      if (url) {
        await scanUrl(url);
      } else {
        setMessages((p) => [
          ...p,
          {
            id: generateUniqueId(),
            content: `⚠️ **No valid URL found**\n\nPlease provide a URL starting with http:// or https://\n\n**Example:**\n\`scan url https://example.com\``,
            sender: 'bot',
            timestamp: new Date(),
          },
        ]);
      }
      setIsTyping(false);
      return;
    }

    // Chat flow
    try {
      const history = toApiHistory([...messages, userMsg]);
      const response = await api.sendChatMessage(history as any);

      if (response.success) {
        // Log RAG metadata if available (for debugging)
        if (response.sources && response.sources.length > 0) {
          console.log('RAG Sources:', response.sources.length);
          console.log('Language:', response.language);
          console.log('LLM Mode:', response.usedLlmMode);
        }

        setMessages((p) => [
          ...p,
          {
            id: generateUniqueId(),
            content: response.response,
            sender: 'bot',
            timestamp: new Date(),
          },
        ]);
      } else {
        throw new Error(response.error || 'Failed to get response');
      }
    } catch (e) {
      console.error('Chat API Error:', e);
      setMessages((p) => [
        ...p,
        {
          id: generateUniqueId(),
          content:
            "⚠️ I'm experiencing technical difficulties. Please try again or contact our emergency helpline at **1930** for immediate assistance.",
          sender: 'bot',
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const Bubble = ({ m }: { m: Message }) => {
    const isUser = m.sender === 'user';
    const bubbleBg = isUser ? theme.colors.surface : theme.colors.background;
    const borderColor = theme.colors.border;

    return (
      <View style={[styles.msgRow, isUser ? styles.rowUser : styles.rowBot]}>
        <View
          style={[
            styles.bubble,
            {
              backgroundColor: bubbleBg,
              borderColor,
              shadowColor: 'rgba(0,0,0,0.2)',
            },
          ]}
        >
          <Text style={[styles.msgText, { color: theme.colors.text }]}>
            {m.content}
          </Text>
          <Text style={[styles.msgTime, { color: theme.colors.textSecondary }]}>
            {m.timestamp.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
        </View>
      </View>
    );
  };

  const canSend = inputText.trim().length > 0 && !isTyping;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar
        barStyle="dark-content" // Always black content for iOS status bar (iOS only)
        translucent={false}
        backgroundColor={theme.colors.background} // Customize background color
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={insets.bottom}
      >
        {/* Header */}
        <GradientCard useGradient style={styles.header}>
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text style={[styles.headerTitle, { color: '#ffffff' }]}>
                Cyber Saathi AI
              </Text>
              <Text
                style={[
                  styles.headerSubtitle,
                  { color: 'rgba(255,255,255,0.9)' },
                ]}
              >
                {isConnected ? '🟢 Online' : '🔴 Offline'}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={() => Linking.openURL('tel:1930')}
              >
                <Text style={styles.headerButtonText}>1930</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerButton}
                onPress={() =>
                  Alert.alert('Clear Chat', 'Clear chat history?', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear',
                      style: 'destructive',
                      onPress: () =>
                        setMessages([
                          {
                            id: '1',
                            content:
                              "Hello! I'm CyberSaathi, your AI-powered cybersecurity assistant. How can I help you stay safe online today?",
                            sender: 'bot',
                            timestamp: new Date(),
                            type: 'info',
                          },
                        ]),
                    },
                  ])
                }
              >
                <Text style={styles.headerButtonText}>Clear</Text>
              </TouchableOpacity>
            </View>
          </View>
        </GradientCard>

        {/* Offline banner */}
        {!isConnected && (
          <View
            style={[
              styles.connectionWarning,
              {
                borderBottomColor: theme.colors.border,
                backgroundColor: (theme.colors.warning + '22') as any,
              },
            ]}
          >
            <Text
              style={{
                color: theme.colors.warning,
                fontWeight: '600',
                textAlign: 'center',
              }}
            >
              ⚠️ Limited functionality - Check your connection
            </Text>
          </View>
        )}

        {/* Messages */}
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            scrollViewRef.current?.scrollToEnd({ animated: true })
          }
        >
          {messages.map((m) => (
            <Bubble key={m.id} m={m} />
          ))}

          {isTyping && (
            <View style={styles.typingContainer}>
              <View
                style={[
                  styles.typingBubble,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View
                  className="typingIndicator"
                  style={styles.typingIndicator}
                >
                  <View
                    style={[
                      styles.typingDot,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  />
                  <View
                    style={[
                      styles.typingDot,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  />
                  <View
                    style={[
                      styles.typingDot,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.typingText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  CyberSaathi is typing...
                </Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Input — themed version of your snippet */}
        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: theme.colors.surface,
              borderTopColor: theme.colors.border,
              paddingBottom: Platform.OS === 'ios' ? insets.bottom : 16,
            },
          ]}
        >
          <View
            style={[
              styles.inputWrapper,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <TextInput
              style={[styles.textInput, { color: theme.colors.text }]}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Ask me"
              placeholderTextColor={theme.colors.textSecondary}
              multiline
              maxLength={3000}
              onSubmitEditing={handleSend}
              blurOnSubmit={false}
              returnKeyType="send"
              autoCapitalize="sentences"
              autoCorrect
              spellCheck
              textAlignVertical="top"
            />

            <TouchableOpacity
              style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
              onPress={handleSend}
              disabled={!canSend}
              activeOpacity={0.9}
              accessibilityRole="button"
              accessibilityLabel="Send message"
            >
              {canSend ? (
                <LinearGradient
                  colors={[
                    theme.colors.primary,
                    (theme.colors as any).secondary ?? theme.colors.primary,
                  ]}
                  style={styles.sendGradient}
                >
                  <Text style={[styles.sendText, { color: '#fff' }]}>Send</Text>
                </LinearGradient>
              ) : (
                <View
                  style={[
                    styles.sendGradient,
                    { backgroundColor: theme.colors.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.sendText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Send
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // Header (GradientCard content)
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerText: { flex: 1, paddingRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  headerSubtitle: { fontSize: 13, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 8 },
  headerButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  headerButtonText: { color: '#fff', fontWeight: '700', fontSize: 12 },

  connectionWarning: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },

  messagesContainer: { flex: 1 },
  messagesContent: { paddingVertical: 20, paddingBottom: 12 },

  msgRow: { flexDirection: 'row', marginBottom: 16, paddingHorizontal: 16 },
  rowUser: { justifyContent: 'flex-end' },
  rowBot: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: width * 0.75,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    padding: 12,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  msgText: { fontSize: 16, lineHeight: 22 },
  msgTime: { fontSize: 12, marginTop: 6 },

  typingContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  typingBubble: {
    padding: 12,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    shadowColor: 'rgba(0,0,0,0.2)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
    maxWidth: width * 0.75,
  },
  typingIndicator: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    marginBottom: 4,
  },
  typingDot: { width: 8, height: 8, borderRadius: 4, opacity: 0.7 },
  typingText: { fontSize: 12, fontStyle: 'italic' },

  inputContainer: {
    borderTopWidth: 1,
    padding: 16,
    shadowColor: 'rgba(0,0,0,0.2)',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    borderRadius: 24,
    padding: 4,
    borderWidth: 1,
    shadowColor: 'rgba(0,0,0,0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    maxHeight: 120,
    minHeight: 40,
    paddingHorizontal: 16,
    paddingVertical: 10,
    textAlignVertical: 'top',
    fontWeight: '400',
  },
  sendButton: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
    marginBottom: 2,
  },
  sendButtonDisabled: {
    shadowOpacity: 0,
    elevation: 0,
  },
  sendGradient: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 60,
    borderRadius: 20,
  },
  sendText: { fontSize: 14, fontWeight: '600' },
});
