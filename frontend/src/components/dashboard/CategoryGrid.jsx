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
    <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Filter files by category">
      <button
        type="button"
        aria-pressed={!selectedCategory}
        onClick={() => onSelectCategory(null)}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all duration-200 ${
          !selectedCategory
            ? 'bg-[#191A23] text-[#B9FF66] border-[1.5px] border-[#191A23] shadow-[0_4px_0_rgba(25,26,35,0.2)]'
            : 'glass-panel text-[#344256] hover:-translate-y-0.5 hover:border-[#191A23]/30 hover:text-[#191A23]'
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
            className={`group inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold transition-all duration-200 ${
              isSelected
                ? 'clay-lime-card text-[#191A23] border-[1.5px] border-[#191A23]'
                : 'glass-panel text-[#344256] hover:-translate-y-0.5 hover:border-[#191A23]/25 hover:text-[#191A23]'
            }`}
          >
            <Icon
              aria-hidden="true"
              className={`w-3.5 h-3.5 transition-transform duration-150 group-hover:scale-110 ${
                isSelected ? 'text-[#191A23]' : 'text-[#191A23]'
              }`}
            />
            <span>{cat.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                isSelected ? 'bg-[#191A23] text-[#B9FF66]' : 'bg-[#EFF3EE] text-[#191A23]'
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
