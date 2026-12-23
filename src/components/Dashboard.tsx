import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Header } from './Header';
import { useAuth } from '../contexts/AuthContext';
import { supabase, UserPreferences, Story } from '../lib/supabase';
import { TextInput } from './TextInput';
import { PreferencesPanel } from './PreferencesPanel';
import { StoryDisplay } from './StoryDisplay';
import { StoriesList } from './StoriesList';
import { TlaBuilder } from './TlaBuilder';
import { LigneBuilder } from './LigneBuilder';

type ProcessedWord = {
  original: string;
  pictogramId?: number;
  pictogramUrl?: string;
  shouldReplace: boolean;
  type?: string;
  isLineBreak?: boolean;
  isAmbiguous?: boolean;
  customLabel?: string;
};

export const Dashboard = () => {
  const { user, signOut } = useAuth();
  const [mode, setMode] = useState<'histoire' | 'tla' | 'ligne'>('histoire');
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentStory, setCurrentStory] = useState<{
    title: string;
    originalText: string;
    processedWords: ProcessedWord[];
  } | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [customWords, setCustomWords] = useState<string[]>([]);

  const handleTextSubmit = async (text: string, title: string) => {
    if (!preferences) return;

    setProcessing(true);

    try {
      const { data: wordLists } = await supabase
        .from('custom_word_lists')
        .select('words')
        .eq('user_id', user!.id)
        .eq('enabled', true);

      const allCustomWords = wordLists
        ? wordLists.flatMap((list) => list.words || [])
        : [];

      setCustomWords(allCustomWords);

      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/process-text`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          language: preferences.language,
          replaceNouns: preferences.replace_nouns,
          replaceVerbs: preferences.replace_verbs,
          replaceAdjectives: preferences.replace_adjectives,
          customWords: allCustomWords,
        }),
      });

      if (!response.ok) {
        throw new Error('Erreur lors du traitement du texte');
      }

      const { processedWords } = await response.json();

      setCurrentStory({
        title,
        originalText: text,
        processedWords,
      });
    } catch (error) {
      console.error('Error processing text:', error);
      alert('Erreur lors du traitement du texte. Veuillez réessayer.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveStory = async (words: ProcessedWord[]) => {
    if (!currentStory || !preferences || !user) return;

    setSaving(true);

    try {
      await supabase.from('stories').insert({
        user_id: user.id,
        title: currentStory.title,
        original_text: currentStory.originalText,
        processed_text: words,
        language: preferences.language,
        settings_snapshot: {
          replace_nouns: preferences.replace_nouns,
          replace_verbs: preferences.replace_verbs,
          replace_adjectives: preferences.replace_adjectives,
          font_size: preferences.font_size,
          line_spacing: preferences.line_spacing,
          custom_words: customWords,
        },
      });

      setCurrentStory({ ...currentStory, processedWords: words });
      setRefreshTrigger((prev) => prev + 1);
      alert('Histoire sauvegardée avec succès !');
    } catch (error) {
      console.error('Error saving story:', error);
      alert('Erreur lors de la sauvegarde. Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
  };

  const handleStorySelect = (story: Story) => {
    setCurrentStory({
      title: story.title,
      originalText: story.original_text,
      processedWords: story.processed_text,
    });
  };

  return (
    <div className="plai-wrap">
      <Header>
        <span className="plai-compte">Connecté : {user?.email}</span>
        <button onClick={() => signOut()} className="plai-btn-ghost flex items-center">
          <LogOut className="w-4 h-4 mr-2" />
          Déconnexion
        </button>
      </Header>

      <main>
        <nav className="plai-tabs" aria-label="Mode">
          {([['histoire', 'Histoire'], ['tla', 'Tableau (TLA)'], ['ligne', 'Ligne du temps']] as const).map(([id, name]) => (
            <button key={id} type="button" className="plai-tab" aria-pressed={mode === id} onClick={() => setMode(id)}>
              {name}
            </button>
          ))}
        </nav>

        {mode === 'tla' && <TlaBuilder />}
        {mode === 'ligne' && <LigneBuilder />}

        {/* Masqué plutôt que démonté : l'histoire en cours n'est pas perdue */}
        <div className={mode === 'histoire' ? 'space-y-6' : 'hidden'}>
            <TextInput onTextSubmit={handleTextSubmit} loading={processing} />

            {currentStory && preferences && (
              <StoryDisplay
                title={currentStory.title}
                processedWords={currentStory.processedWords}
                fontSize={preferences.font_size || 14}
                lineSpacing={preferences.line_spacing || 1.5}
                onSave={handleSaveStory}
                saving={saving}
                language={preferences.language}
                hideTextUnderPictograms={preferences.hide_text_under_pictograms || false}
              />
            )}

            <StoriesList
              onStorySelect={handleStorySelect}
              refreshTrigger={refreshTrigger}
            />

            <PreferencesPanel onPreferencesChange={setPreferences} />
        </div>
      </main>
    </div>
  );
};
