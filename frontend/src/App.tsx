import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BranchProvider } from './features/branches/BranchContext';
import { MainLayout } from './layouts/MainLayout';
import { appQueryClient } from './lib/queryClient';
import { AdmissionPage } from './pages/AdmissionPage';
import { DailyCollectionPage } from './pages/DailyCollectionPage';
import { OverviewPage } from './pages/OverviewPage';
import { SetupPage } from './pages/SetupPage';
import { StudentDetailsHubPage } from './pages/StudentDetailsHubPage';
import { StudentDetailsPage } from './pages/StudentDetailsPage';
import { StudentListPage } from './pages/StudentListPage';

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={appQueryClient}>
        <BranchProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<MainLayout />}>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/setup" element={<SetupPage />} />
                <Route path="/admission" element={<AdmissionPage />} />
                <Route path="/students" element={<StudentListPage />} />
                <Route path="/student-details" element={<StudentDetailsHubPage />} />
                <Route path="/students/:studentId" element={<StudentDetailsPage />} />
                <Route path="/collections" element={<DailyCollectionPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </BranchProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
