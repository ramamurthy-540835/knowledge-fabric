import React from 'react';
import { ChatResponseChunk } from '@/lib/types';

interface ExecutionTraceProps {
  loading: boolean;
  durationMs: number | null;
  tokens: number | null;
  plannerModel?: string;
  coderModel?: string;
  streamingChunks?: ChatResponseChunk[]; // For chat mode
}

const ExecutionTrace: React.FC<ExecutionTraceProps> = ({
  loading,
  durationMs,
  tokens,
  plannerModel,
  coderModel,
  streamingChunks,
}) => {
  if (loading && !streamingChunks) { // Don't show "calculating" for streaming, as it's real-time
    return (
      <div className="flex justify-between items-center bg-gray-100 p-3 rounded-md border border-card-border">
        <span className="text-gray-600">Calculating...</span>
      </div>
    );
  }

  const lastChunk = streamingChunks && streamingChunks.length > 0 ? streamingChunks[streamingChunks.length - 1] : null;

  return (
    <div className="flex flex-wrap gap-4 justify-between items-center bg-white p-4 rounded-lg shadow-md border border-card-border text-sm text-gray-700">
      {durationMs !== null && (
        <div className="flex items-center">
          <span className="font-semibold mr-1">Total Duration:</span>
          <span>{(durationMs / 1000).toFixed(2)} s</span>
        </div>
      )}
      {tokens !== null && (
        <div className="flex items-center">
          <span className="font-semibold mr-1">Tokens:</span>
          <span>{tokens}</span>
        </div>
      )}
      {plannerModel && (
        <div className="flex items-center">
          <span className="font-semibold mr-1">Planner Model:</span>
          <span>{plannerModel}</span>
        </div>
      )}
      {coderModel && (
        <div className="flex items-center">
          <span className="font-semibold mr-1">Coder Model:</span>
          <span>{coderModel}</span>
        </div>
      )}
      {lastChunk && lastChunk.done && lastChunk.totalDuration && (
        <div className="flex items-center">
          <span className="font-semibold mr-1">Stream Duration:</span>
          <span>{(lastChunk.totalDuration / 1_000_000_000).toFixed(2)} s</span>
        </div>
      )}
      {lastChunk && lastChunk.done && lastChunk.evalCount && (
        <div className="flex items-center">
          <span className="font-semibold mr-1">Stream Tokens:</span>
          <span>{lastChunk.promptEvalCount + lastChunk.evalCount}</span>
        </div>
      )}
    </div>
  );
};

export default ExecutionTrace;
