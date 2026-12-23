import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Auth } from './components/Auth';
import { Dashboard } from './components/Dashboard';
import { DysToggle } from './components/DysToggle';
import { Lecteur } from './components/Lecteur';
import { codeFrom } from './lib/lecteur';

function AppContent() {
  const { user, loading, passwordRecovery } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center">
        <div className="text-xl text-gray-600">Chargement...</div>
      </div>
    );
  }

  return user && !passwordRecovery ? <Dashboard /> : <Auth />;
}

// Lien de lecture (?lire=code) : l'élève n'a pas de compte, l'écran passe avant la connexion.
const code = codeFrom(window.location.search);

function App() {
  if (code !== null) {
    return (
      <>
        <Lecteur code={code} />
        <DysToggle />
      </>
    );
  }

  return (
    <AuthProvider>
      <AppContent />
      <DysToggle />
    </AuthProvider>
  );
}

export default App;
