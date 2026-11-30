import React from 'react';
import { 
  FileText, 
  Image as ImageIcon, 
  Film, 
  Archive, 
  Code2, 
  Folder 
} from 'lucide-react';

export const CategoryGrid = ({ categories, onSelectCategory, selectedCategory }) => {
  const catItems = [
    { id: 'documents', label: 'Documents', icon: FileText, color: 'text-blue-600 bg-blue-50 border-blue-200' },
    { id: 'images', label: 'Images', icon: ImageIcon, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
    { id: 'media', label: 'Media & Audio', icon: Film, color: 'text-purple-600 bg-purple-50 border-purple-200' },
    { id: 'archives', label: 'Archives & ZIP', icon: Archive, color: 'text-amber-600 bg-amber-50 border-amber-200' },
    { id: 'code', label: 'Code & Scripts', icon: Code2, color: 'text-indigo-600 bg-indigo-50 border-indigo-200' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">File Categories</h2>
        {selectedCategory && (
          <button
            onClick={() => onSelectCategory(null)}
            className="text-xs text-[#15803D] hover:underline font-semibold"
          >
            Clear Filter (Show All)
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {catItems.map((cat) => {
          const Icon = cat.icon;
          const count = categories ? (categories[cat.id] || 0) : 0;
          const isSelected = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              onClick={() => onSelectCategory(isSelected ? null : cat.id)}
              className={`p-4 rounded-2xl border text-left transition-all ${
                isSelected
                  ? 'bg-[#DCFCE7] border-[#15803D] shadow-sm'
                  : 'bg-white border-slate-200/80 hover:border-emerald-300 hover:shadow-2xs'
              }`}
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${cat.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="font-semibold text-sm text-slate-900 leading-tight">{cat.label}</div>
              <div className="text-xs text-slate-500 mt-1 font-medium">{count} {count === 1 ? 'file' : 'files'}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
