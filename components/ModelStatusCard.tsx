import React from 'react';
import { ModelStatus, OllamaModel } from '@/lib/types';
import { CheckCircleIcon, XCircleIcon, InformationCircleIcon } from '@heroicons/react/24/outline';

interface ModelStatusCardProps {
  status: ModelStatus;
}

const ModelStatusCard: React.FC<ModelStatusCardProps> = ({ status }) => {
  const icon = status.available ? (
    <CheckCircleIcon className="h-5 w-5 text-green-500 mr-2" />
  ) : (
    <XCircleIcon className="h-5 w-5 text-red-500 mr-2" />
  );

  return (
    <div className="flex items-center p-3 bg-white border border-card-border rounded-md shadow-sm">
      {icon}
      <span className="font-semibold text-gray-800">{status.name}</span>
      {status.error && (
        <div className="ml-auto flex items-center text-red-600 text-sm">
          <InformationCircleIcon className="h-4 w-4 mr-1" />
          <span>Error</span>
        </div>
      )}
    </div>
  );
};

export default ModelStatusCard;
