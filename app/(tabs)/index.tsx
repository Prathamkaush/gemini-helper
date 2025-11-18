import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ActivityIndicator, ScrollView, Alert, TouchableOpacity } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import { GoogleGenerativeAI } from '@google/generative-ai';

// 🔥 CHANGE 1: DO NOT hardcode the API Key in the main file.
// In a real app, use environment variables (e.g., expo-constants or a .env file).
// For this example, we'll keep the key location simple but add a strong warning.
// ⚠️ WARNING: Never commit your API Key directly to a public repository!
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY; // Ensure you set this in your environment

// Initialize Gemini
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

export default function App() {
  const [recording, setRecording] = useState(null);
  const [recordingStatus, setRecordingStatus] = useState('idle');
  const [transcription, setTranscription] = useState('');
  const [summary, setSummary] = useState('');

  useEffect(() => {
    (async () => {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') Alert.alert('Permission denied', 'Microphone access is required.');
    })();
  }, []);

  const startRecording = async () => {
    try {
      setTranscription('');
      setSummary('');
      setRecordingStatus('recording');

      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      
      const newRecording = new Audio.Recording();
      await newRecording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await newRecording.startAsync();
      setRecording(newRecording);
    } catch (err) {
      console.error('Failed to start recording', err);
      Alert.alert('Recording Error', 'Failed to start microphone.');
      setRecordingStatus('idle');
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    setRecordingStatus('processing');
    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();
    
    // Crucial: Set recording to null *before* processing begins
    setRecording(null); 
    
    // Send to Gemini
    await processAudioWithGemini(uri);
  };

  // 🔥 CHANGE 2: Added robust logging and URI validation
 // ... (Model initialization is changed above) ...

// ... (Your other functions and imports above) ...

const processAudioWithGemini = async (audioUri) => {
    try {
        if (!audioUri) {
            throw new Error("Audio URI is missing after recording stopped.");
        }
        
        console.log('1. Audio URI received:', audioUri);

        // 1. Convert Audio File to Base64 (This part is working)
        const base64Audio = await FileSystem.readAsStringAsync(audioUri, {
            encoding: 'base64', 
        });
        console.log('2. Successfully converted audio to Base64 (Size:', base64Audio.length, 'bytes)');

        // 🔥 FIX: Define the 'prompt' variable here. It was missing in the scope.
        const prompt = `
          Listen to this audio clip. 
          First, provide a highly accurate word-for-word transcription.
          Second, provide a concise summary of the key points.
          
          Format your response strictly as follows:
          [TRANSCRIPTION_START]
          ...insert text here...
          [TRANSCRIPTION_END]
          
          [SUMMARY_START]
          ...insert summary here...
          [SUMMARY_END]
        `;

        // 3. Prepare the Payload - This is the API call
        const result = await model.generateContent([
            prompt, // <-- This is where the error was thrown previously
            {
                inlineData: {
                    data: base64Audio,
                    mimeType: 'audio/mp4',
                },
            },
        ]);
        console.log('3. Gemini API call completed successfully.');

        // 4. Parse the Response
        const responseText = result.response.text().trim();
        
        // Simple parsing logic to separate transcript from summary
        const transMatch = responseText.match(/\[TRANSCRIPTION_START\]([\s\S]*?)\[TRANSCRIPTION_END\]/);
        const sumMatch = responseText.match(/\[SUMMARY_START\]([\s\S]*?)\[SUMMARY_END\]/);

        const cleanTrans = transMatch ? transMatch[1].trim() : "Parsing failed: Transcription not found in response markers. Showing full response instead.";
        const cleanSum = sumMatch ? sumMatch[1].trim() : "Parsing failed: Summary not found in response markers. Showing full response instead.";
        
        // Fallback for failed parsing or if Gemini didn't follow the exact format
        if (!transMatch || !sumMatch) {
            console.warn("Gemini did not follow the parsing format exactly. Displaying raw text.");
            setTranscription(responseText);
            setSummary("Check raw transcription for content.");
        } else {
            setTranscription(cleanTrans);
            setSummary(cleanSum);
        }

        setRecordingStatus('finished');

    } catch (error) {
        console.error('--- CRITICAL GEMINI PROCESSING ERROR ---');
        console.error('Error:', error.message);
        console.error('Check: 1. API Key, 2. Model Name, 3. Internet connection.'); 
        
        Alert.alert('Processing Error', `Failed: ${error.message.substring(0, 80)}...`);
        setRecordingStatus('idle');
    }
};

// ... (Rest of your App component and styles) ...
  return (
    <View style={styles.container}>
      <Text style={styles.header}>Gemini Voice Assistant</Text>

      <View style={styles.controls}>
        {recordingStatus === 'recording' ? (
          <TouchableOpacity style={[styles.button, styles.stopButton]} onPress={stopRecording}>
            <Text style={styles.buttonText}>Stop & Analyze</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity 
            style={[styles.button, styles.recordButton]} 
            onPress={startRecording}
            disabled={recordingStatus === 'processing'}
          >
            <Text style={styles.buttonText}>
              {recordingStatus === 'processing' ? 'Gemini is thinking...' : 'Record Audio'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {recordingStatus === 'processing' && (
        <ActivityIndicator size="large" color="#0000ff" style={{ marginTop: 20 }} />
      )}

      <ScrollView style={styles.resultsContainer}>
        {transcription ? (
          <View style={styles.card}>
            <Text style={styles.label}>🗣️ Transcription:</Text>
            <Text style={styles.bodyText}>{transcription}</Text>
          </View>
        ) : null}

        {summary ? (
          <View style={styles.card}>
            <Text style={styles.label}>🤖 AI Summary:</Text>
            <Text style={styles.bodyText}>{summary}</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4f8', paddingTop: 60, paddingHorizontal: 20 },
  header: { fontSize: 26, fontWeight: '800', textAlign: 'center', marginBottom: 30, color: '#1a73e8' },
  controls: { alignItems: 'center' },
  button: { paddingVertical: 15, paddingHorizontal: 30, borderRadius: 30, elevation: 4 },
  recordButton: { backgroundColor: '#1a73e8' },
  stopButton: { backgroundColor: '#e53935' },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  resultsContainer: { marginTop: 30, flex: 1 },
  card: { backgroundColor: 'white', padding: 20, borderRadius: 16, marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, elevation: 3 },
  label: { fontSize: 18, fontWeight: '700', marginBottom: 8, color: '#333' },
  bodyText: { fontSize: 16, lineHeight: 24, color: '#444' },
});