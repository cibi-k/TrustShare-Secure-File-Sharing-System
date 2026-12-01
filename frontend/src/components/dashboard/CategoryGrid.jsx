import React from 'react';
import {
  FileText,
  Image as ImageIcon,
  Film,
  Archive,
  Code2,
  Layers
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
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onSelectCategory(null)}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition-all duration-150 ${
          !selectedCategory
            ? 'bg-[#15803D] text-white border-[#15803D] shadow-sm'
            : 'bg-white text-slate-600 border-slate-200/80 hover:border-[#15803D]/40 hover:text-[#166534] hover:bg-[#F0FDF4]'
        }`}
      >
        <Layers className="w-3.5 h-3.5" />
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
            onClick={() => onSelectCategory(isSelected ? null : cat.id)}
            className={`group inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition-all duration-150 ${
              isSelected
                ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D]/40 font-semibold'
                : 'bg-white text-slate-600 border-slate-200/80 hover:border-[#15803D]/40 hover:text-[#166534] hover:bg-[#F0FDF4]'
            }`}
          >
            <Icon
              className={`w-3.5 h-3.5 transition-transform duration-150 group-hover:scale-110 ${
                isSelected ? 'text-[#15803D]' : 'text-slate-400 group-hover:text-[#15803D]'
              }`}
            />
            <span>{cat.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                isSelected
                  ? 'bg-white text-[#166534]'
                  : 'bg-slate-100 text-slate-500'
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
