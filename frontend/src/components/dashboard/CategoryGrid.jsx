import React from 'react';
import {
  FileText,
  Image as ImageIcon,
  Film,
  Archive,
  Code2,
  Layers,
} from 'lucide-react';

export const CategoryGrid = ({ categories, onSelectCategory, selectedCategory }) => {
  const catItems = [
    { id: 'documents', label: 'Documents', icon: FileText },
    { id: 'images', label: 'Images', icon: ImageIcon },
    { id: 'media', label: 'Media', icon: Film },
    { id: 'archives', label: 'Archives', icon: Archive },
    { id: 'code', label: 'Code', icon: Code2 },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter files by category">
      <button
        type="button"
        aria-pressed={!selectedCategory}
        onClick={() => onSelectCategory(null)}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition-all duration-150 ${
          !selectedCategory
            ? 'bg-[#0B2418] text-[#DCFCE7] border-[#0B2418] shadow-sm'
            : 'glass-panel text-[#344256] hover:border-[#15803D]/40 hover:text-[#166534]'
        }`}
      >
        <Layers className="w-3.5 h-3.5" aria-hidden="true" />
        <span>All Files</span>
      </button>

      {catItems.map((cat) => {
        const Icon = cat.icon;
        const count = categories ? categories[cat.id] || 0 : 0;
        const isSelected = selectedCategory === cat.id;

        return (
          <button
            key={cat.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectCategory(isSelected ? null : cat.id)}
            className={`group inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition-all duration-150 ${
              isSelected
                ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D]/45 font-semibold shadow-sm'
                : 'glass-panel text-[#344256] hover:border-[#15803D]/35 hover:text-[#166534]'
            }`}
          >
            <Icon
              aria-hidden="true"
              className={`w-3.5 h-3.5 transition-transform duration-150 group-hover:scale-110 ${
                isSelected ? 'text-[#15803D]' : 'text-[#344256]/60 group-hover:text-[#15803D]'
              }`}
            />
            <span>{cat.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                isSelected ? 'bg-white text-[#166534]' : 'bg-[#F7F8FA] text-[#344256]'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
};
