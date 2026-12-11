import { BookOpen, Building2, Layers } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent } from '../components/ui/card';
import { BranchManagement } from '../features/branches/BranchManagement';
import { ProgramManagement } from '../features/programs/ProgramManagement';
import { cn } from '../lib/utils';

type SetupTab = 'all' | 'branches' | 'programs';

export function SetupPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: SetupTab = rawTab === 'branches' || rawTab === 'programs' ? rawTab : 'all';

  function selectTab(next: SetupTab) {
    if (next === 'all') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: next });
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Setup Management</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Configure training institute branches, create programs with courses, and update
              current course fees for future admissions.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Setup Management sections"
            className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => selectTab('all')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                activeTab === 'all'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              All Sections
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'branches'}
              onClick={() => selectTab('branches')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                activeTab === 'branches'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              Branches
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'programs'}
              onClick={() => selectTab('programs')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                activeTab === 'programs'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Programs &amp; Courses
            </button>
          </div>
        </CardContent>
      </Card>

      {(activeTab === 'all' || activeTab === 'branches') && <BranchManagement />}
      {(activeTab === 'all' || activeTab === 'programs') && <ProgramManagement />}
    </div>
  );
}
