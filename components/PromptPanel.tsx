import React from 'react';
import { OllamaModel, CodeGenMode } from '@/lib/types';

interface PromptPanelProps {
  prompt: string;
  onPromptChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  selectedMode: CodeGenMode | 'reason-code' | 'chat';
  onModeChange: (mode: CodeGenMode | 'reason-code' | 'chat') => void;
  selectedModel: OllamaModel;
  onModelChange: (model: OllamaModel) => void;
  onRun: () => void;
  onStream: () => void;
  onClear: () => void;
  onCopyResponse: () => void;
  loading: boolean;
  canStream: boolean;
}

const PromptPanel: React.FC<PromptPanelProps> = ({
  prompt,
  onPromptChange,
  selectedMode,
  onModeChange,
  selectedModel,
  onModelChange,
  onRun,
  onStream,
  onClear,
  onCopyResponse,
  loading,
  canStream,
}) => {
  return (
    <div className="bg-white p-6 rounded-lg shadow-md border border-card-border">
      <h2 className="text-xl font-semibold mb-4 text-gray-800">Prompt</h2>
      <textarea
        className="w-full h-40 p-3 mb-4 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-blue resize-y"
        placeholder="Enter your coding task or question here..."
        value={prompt}
        onChange={onPromptChange}
        disabled={loading}
      />

      <div className="mb-4">
        <label className="block text-gray-700 text-sm font-bold mb-2">Mode:</label>
        <div className="flex flex-wrap gap-2">
          <button
            className={`px-4 py-2 rounded-md border ${
              selectedMode === 'code' ? 'bg-primary-blue text-white border-primary-blue' : 'bg-gray-100 text-gray-700 border-gray-300'
            } hover:bg-primary-blue hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
            onClick={() => onModeChange('code')}
            disabled={loading}
          >
            Code Direct (Qwen)
          </button>
          <button
            className={`px-4 py-2 rounded-md border ${
              selectedMode === 'reason' ? 'bg-primary-blue text-white border-primary-blue' : 'bg-gray-100 text-gray-700 border-gray-300'
            } hover:bg-primary-blue hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
            onClick={() => onModeChange('reason')}
            disabled={loading}
          >
            Reason Only (DeepSeek)
          </button>
          <button
            className={`px-4 py-2 rounded-md border ${
              selectedMode === 'reason-code' ? 'bg-primary-blue text-white border-primary-blue' : 'bg-gray-100 text-gray-700 border-gray-300'
            } hover:bg-primary-blue hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
            onClick={() => onModeChange('reason-code')}
            disabled={loading}
          >
            Reason First → Code (DeepSeek + Qwen)
          </button>
          <button
            className={`px-4 py-2 rounded-md border ${
              selectedMode === 'chat' ? 'bg-primary-blue text-white border-primary-blue' : 'bg-gray-100 text-gray-700 border-gray-300'
            } hover:bg-primary-blue hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
            onClick={() => onModeChange('chat')}
            disabled={loading}
          >
            Stream Chat
          </button>
        </div>
      </div>

      <div className="mb-6">
        <label className="block text-gray-700 text-sm font-bold mb-2">Model:</label>
        <select
          className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-blue disabled:opacity-50 disabled:cursor-not-allowed"
          value={selectedModel}
          onChange={(e) => onModelChange(e.target.value as OllamaModel)}
          disabled={loading || selectedMode === 'reason-code' || selectedMode === 'chat'} // Model selection disabled for reason-code and chat mode
        >
          <option value="qwen2.5-coder:7b">Qwen Coder 7B</option>
          <option value="deepseek-r1:8b">DeepSeek R1 8B</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          className="flex-1 px-4 py-2 bg-primary-blue text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={onRun}
          disabled={loading || selectedMode === 'chat'}
        >
          {loading && selectedMode !== 'chat' ? 'Running...' : 'Run'}
        </button>
        <button
          className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={onStream}
          disabled={loading || !canStream || selectedMode !== 'chat'}
        >
          {loading && selectedMode === 'chat' ? 'Streaming...' : 'Stream'}
        </button>
        <button
          className="flex-1 px-4 py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={onClear}
          disabled={loading}
        >
          Clear
        </button>
        <button
          className="flex-1 px-4 py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={onCopyResponse}
          disabled={loading}
        >
          Copy Response
        </button>
      </div>
    </div>
  );
};

export default PromptPanel;
