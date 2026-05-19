import React, { useState, useEffect } from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { tomorrow } from 'react-syntax-highlighter/dist/cjs/styles/prism';

interface OutputTabsProps {
  response: string;
  plan?: string;
  code?: string;
  rawJson?: string;
  loading: boolean;
  error?: string;
}

type Tab = 'response' | 'plan' | 'code' | 'raw_json';

const OutputTabs: React.FC<OutputTabsProps> = ({
  response,
  plan,
  code,
  rawJson,
  loading,
  error,
}) => {
  const [activeTab, setActiveTab] = useState<Tab>('response');

  useEffect(() => {
    if (plan && activeTab === 'response') {
      setActiveTab('plan'); // Switch to plan if available
    }
    if (!plan && !code && activeTab !== 'response') {
      setActiveTab('response'); // Fallback if plan/code disappear
    }
  }, [plan, code, activeTab]);

  const getLanguage = (text: string, tab: Tab) => {
    if (tab === 'code') return 'typescript'; // Assume code is typescript for now, could be smarter
    if (tab === 'raw_json') return 'json';
    return 'plaintext';
  };

  const renderContent = (content: string | undefined, tab: Tab) => {
    if (loading) {
      return (
        <div className="p-4 text-center text-gray-500">
          Generating response...
        </div>
      );
    }
    if (!content) {
      return (
        <div className="p-4 text-center text-gray-500">
          No content for this tab.
        </div>
      );
    }

    // Apply syntax highlighting
    return (
      <SyntaxHighlighter language={getLanguage(content, tab)} style={tomorrow} customStyle={{
        backgroundColor: 'transparent',
        padding: '1rem',
        borderRadius: '0.375rem',
        overflowX: 'auto',
        fontSize: '0.9rem',
        lineHeight: '1.5',
      }}>
        {content}
      </SyntaxHighlighter>
    );
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-md border border-card-border">
      <div className="flex border-b border-gray-200 mb-4">
        <TabButton tab="response" activeTab={activeTab} onClick={setActiveTab} label="Response" />
        {plan && <TabButton tab="plan" activeTab={activeTab} onClick={setActiveTab} label="Plan" />}
        {code && <TabButton tab="code" activeTab={activeTab} onClick={setActiveTab} label="Code" />}
        {rawJson && <TabButton tab="raw_json" activeTab={activeTab} onClick={setActiveTab} label="Raw JSON" />}
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-100 text-red-700 border border-red-300 rounded-md">
          <strong>Error:</strong> {error}
        </div>
      )}

      <div className="overflow-auto max-h-[500px] border border-gray-200 rounded-md">
        {activeTab === 'response' && renderContent(response, 'response')}
        {activeTab === 'plan' && renderContent(plan, 'plan')}
        {activeTab === 'code' && renderContent(code, 'code')}
        {activeTab === 'raw_json' && renderContent(rawJson, 'raw_json')}
      </div>
    </div>
  );
};

interface TabButtonProps {
  tab: Tab;
  activeTab: Tab;
  onClick: (tab: Tab) => void;
  label: string;
}

const TabButton: React.FC<TabButtonProps> = ({ tab, activeTab, onClick, label }) => (
  <button
    className={`py-2 px-4 text-sm font-medium ${
      activeTab === tab
        ? 'border-b-2 border-primary-blue text-primary-blue'
        : 'text-gray-500 hover:text-gray-700'
    } focus:outline-none`}
    onClick={() => onClick(tab)}
  >
    {label}
  </button>
);

export default OutputTabs;
