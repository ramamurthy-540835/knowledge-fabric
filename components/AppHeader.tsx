import React from 'react';

const AppHeader: React.FC = () => {
  return (
    <header className="py-6 px-8 bg-primary-blue text-white shadow-md">
      <h1 className="text-3xl font-bold tracking-tight">Local Ollama Coding Agents</h1>
      <p className="text-lg mt-1 opacity-90">Reason with DeepSeek. Code with Qwen. Run fully local.</p>
    </header>
  );
};

export default AppHeader;
