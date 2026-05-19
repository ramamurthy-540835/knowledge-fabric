
"use client";

import { useState, useEffect, useCallback } from 'react';
import AppHeader from '@/components/AppHeader';
import ModelStatusCard from '@/components/ModelStatusCard';
import PromptPanel from '@/components/PromptPanel';
import OutputTabs from '@/components/OutputTabs';
import ExecutionTrace from '@/components/ExecutionTrace';
import {
  OllamaModel,
  CodeGenMode,
  ModelStatus,
  GenerateResponse,
  ReasonCodeResponse,
  ChatResponseChunk,
  ChatMessage
} from '@/lib/types';
import { InformationCircleIcon } from '@heroicons/react/24/outline';


const defaultPrompt = `Create a Next.js component that displays a list of items.
- It should accept an array of strings as a prop.
- Use Tailwind CSS for styling.
- Each item should be a list item with a subtle hover effect.`;

export default function Home() {
  const [prompt, setPrompt] = useState<string>(defaultPrompt);
  const [selectedMode, setSelectedMode] = useState<CodeGenMode | 'reason-code' | 'chat'>('reason-code');
  const [selectedModel, setSelectedModel] = useState<OllamaModel>('qwen2.5-coder:7b');
  const [modelStatuses, setModelStatuses] = useState<ModelStatus[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [response, setResponse] = useState<string>('');
  const [plan, setPlan] = useState<string>('');
  const [code, setCode] = useState<string>('');
  const [rawJson, setRawJson] = useState<string>('');
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [tokens, setTokens] = useState<number | null>(null);
  const [plannerModel, setPlannerModel] = useState<OllamaModel | undefined>(undefined);
  const [coderModel, setCoderModel] = useState<OllamaModel | undefined>(undefined);
  const [streamingChunks, setStreamingChunks] = useState<ChatResponseChunk[]>([]);

  const fetchModelStatuses = useCallback(async () => {
    try {
      const res = await fetch('/api/ollama/models');
      if (!res.ok) {
        throw new Error(`Failed to fetch model statuses: ${res.statusText}`);
      }
      const data: ModelStatus[] = await res.json();
      setModelStatuses(data);
    } catch (err: any) {
      console.error("Error fetching model statuses:", err);
      setError(`Failed to load model statuses: ${err.message}`);
      setModelStatuses([
        { name: 'qwen2.5-coder:7b', available: false, error: err.message },
        { name: 'deepseek-r1:8b', available: false, error: err.message },
      ]);
    }
  }, []);

  useEffect(() => {
    fetchModelStatuses();
    const interval = setInterval(fetchModelStatuses, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, [fetchModelStatuses]);

  useEffect(() => {
    // Update model selection based on mode
    if (selectedMode === 'code') {
      setSelectedModel('qwen2.5-coder:7b');
    } else if (selectedMode === 'reason') {
      setSelectedModel('deepseek-r1:8b');
    }
    // For 'reason-code' and 'chat', model selector is either disabled or can be user selected,
    // but the API calls will use specific models.
  }, [selectedMode]);

  const clearOutputs = () => {
    setResponse('');
    setPlan('');
    setCode('');
    setRawJson('');
    setDurationMs(null);
    setTokens(null);
    setPlannerModel(undefined);
    setCoderModel(undefined);
    setError(null);
    setStreamingChunks([]);
  };

  const handleSubmit = async () => {
    clearOutputs();
    setLoading(true);

    try {
      let apiEndpoint = '';
      let requestBody: any = {};
      let result: GenerateResponse | ReasonCodeResponse;

      if (selectedMode === 'reason-code') {
        apiEndpoint = '/api/ollama/reason-code';
        requestBody = { prompt };
      } else if (selectedMode === 'code' || selectedMode === 'reason') {
        apiEndpoint = '/api/ollama/code-gen';
        requestBody = { prompt, model: selectedModel, mode: selectedMode };
      } else {
        setError("Invalid mode selected for non-streaming operation.");
        setLoading(false);
        return;
      }

      const res = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || `API error: ${res.statusText}`);
      }

      result = await res.json();

      if ('plan' in result && 'code' in result) { // ReasonCodeResponse
        setPlan(result.plan);
        setCode(result.code);
        setResponse(`Plan:\n${result.plan}\n\nCode:\n${result.code}`);
        setPlannerModel(result.plannerModel);
        setCoderModel(result.coderModel);
        setDurationMs(result.durationMs);
        setTokens(null); // Tokens not directly returned by reason-code
        setRawJson(JSON.stringify(result, null, 2));
      } else if ('response' in result) { // GenerateResponse
        setResponse(result.response);
        setDurationMs(result.durationMs);
        setTokens(result.tokens || null);
        if (selectedMode === 'code') setCode(result.response);
        if (selectedMode === 'reason') setPlan(result.response);
        setRawJson(JSON.stringify(result, null, 2));
      }

    } catch (err: any) {
      console.error("Submission error:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStream = async () => {
    clearOutputs();
    setLoading(true);
    setResponse(''); // Clear response for streaming

    try {
      const messages: ChatMessage[] = [{ role: "user", content: prompt }];
      const res = await fetch('/api/ollama/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ messages, model: selectedModel }),
      });

      if (!res.ok || !res.body) {
        const errorText = await res.text();
        throw new Error(errorText || `API error: ${res.statusText}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulatedResponse = '';
      let currentChunks: ChatResponseChunk[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n').filter(line => line.trim() !== '');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.substring(6);
            try {
              const json: ChatResponseChunk = JSON.parse(data);
              currentChunks = [...currentChunks, json];
              setStreamingChunks(currentChunks);

              if (json.error) {
                throw new Error(json.error);
              }
              if (json.content) {
                accumulatedResponse += json.content;
                setResponse(accumulatedResponse);
              }
              if (json.done) {
                setDurationMs(json.totalDuration ? json.totalDuration / 1_000_000 : null); // Nanoseconds to milliseconds
                setTokens(json.promptEvalCount + json.evalCount);
                setRawJson(JSON.stringify(json, null, 2));
                setLoading(false);
                return; // Stream complete
              }
            } catch (parseError: any) {
              console.error('Failed to parse streaming JSON:', data, parseError);
              setError(`Failed to parse streaming response: ${parseError.message}`);
              setLoading(false);
              return;
            }
          }
        }
      }

    } catch (err: any) {
      console.error("Streaming error:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };


  const handleCopyResponse = () => {
    navigator.clipboard.writeText(response);
    // Optionally show a "Copied!" message
  };

  return (
    <div className="min-h-screen bg-background-light flex flex-col">
      <AppHeader />
      <main className="flex-grow container mx-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section>
          <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {modelStatuses.map((status) => (
              <ModelStatusCard key={status.name} status={status} />
            ))}
            {modelStatuses.length > 0 && modelStatuses.some(s => !s.available) && (
              <div className="md:col-span-2 p-3 bg-yellow-100 text-yellow-700 border border-yellow-300 rounded-md">
                <InformationCircleIcon className="h-5 w-5 inline mr-2" />
                Some models are not available. Please ensure Ollama is running and models are pulled.
              </div>
            )}
            {error && (
              <div className="md:col-span-2 p-3 bg-red-100 text-red-700 border border-red-300 rounded-md">
                <strong>Error:</strong> {error}
              </div>
            )}
          </div>
          <PromptPanel
            prompt={prompt}
            onPromptChange={(e) => setPrompt(e.target.value)}
            selectedMode={selectedMode}
            onModeChange={setSelectedMode}
            selectedModel={selectedModel}
            onModelChange={setSelectedModel}
            onRun={handleSubmit}
            onStream={handleStream}
            onClear={clearOutputs}
            onCopyResponse={handleCopyResponse}
            loading={loading}
            canStream={true}
          />
        </section>

        <section className="flex flex-col gap-6">
          <ExecutionTrace
            loading={loading}
            durationMs={durationMs}
            tokens={tokens}
            plannerModel={plannerModel}
            coderModel={coderModel}
            streamingChunks={streamingChunks}
          />
          <OutputTabs
            response={response}
            plan={plan}
            code={code}
            rawJson={rawJson}
            loading={loading}
            error={error}
          />
        </section>
      </main>
    </div>
  );
}
