import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { AppShell } from './shared/AppShell';
import { Header } from './shared/Header';
import { Loading } from './shared/ui';

const Login = lazy(() => import('./auth/Login'));
const Callback = lazy(() => import('./auth/Callback'));
const MyDesigns = lazy(() => import('./main/MyDesigns'));
const DesignForm = lazy(() => import('./main/DesignForm'));
const Explore = lazy(() => import('./public/Explore'));
const DesignPage = lazy(() => import('./public/DesignPage'));
const NotFound = lazy(() => import('./shared/NotFound'));

export default function App() {
  return (
    <AppShell>
      <BrowserRouter basename="/app">
        <Header />
        <main id="main" className="app-main wrap">
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<MyDesigns />} />
              <Route path="/login" element={<Login />} />
              <Route path="/auth/callback" element={<Callback />} />
              <Route path="/new" element={<DesignForm />} />
              <Route path="/d/:id/edit" element={<DesignForm />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/explore/:id" element={<DesignPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
      </BrowserRouter>
    </AppShell>
  );
}
