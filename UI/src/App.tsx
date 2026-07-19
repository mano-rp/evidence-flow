import { useArtifactParser } from './hooks/useArtifactParser';
import { DropOverlay } from './components/DropOverlay';
import { LoadingView } from './components/LoadingView';
import { ErrorView } from './components/ErrorView';
import { UploadPrompt } from './components/UploadPrompt';
import { ResultView } from './components/ResultView';
import { ParsingAnalytics } from './components/ParsingAnalytics';

export default function App() {
  const {
    isDragging,
    isParsing,
    result,
    error,
    copied,
    parseStats,
    fileInputRef,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleFileChange,
    triggerFileSelect,
    handleCopy,
    handleReset,
  } = useArtifactParser();

  return (
    <div 
      className={`min-h-screen w-full flex flex-col font-sans transition-colors duration-200 select-none bg-[#111111] text-[#E5E5E5] ${
        !result ? 'cursor-pointer' : ''
      }`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (
          target.closest('button') || 
          target.closest('pre') || 
          target.closest('input') || 
          target.closest('.sidebar-card')
        ) {
          return;
        }
        triggerFileSelect();
      }}
    >
      <input 
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="*"
      />

      <div 
        className={`flex-1 flex flex-col lg:flex-row w-full mx-auto gap-6 justify-center ${
          result 
            ? 'max-w-full px-4 md:px-10 py-4 md:py-8 items-stretch lg:items-start' 
            : 'max-w-7xl px-4 md:px-8 py-6 md:py-10 items-center'
        }`}
      >
        {/* Main Content Column */}
        <div className="flex-1 min-w-0 w-full flex flex-col justify-center">
          {isParsing ? (
            <LoadingView />
          ) : error ? (
            <ErrorView error={error} onReset={handleReset} />
          ) : result ? (
            <ResultView 
              result={result} 
              copied={copied} 
              onCopy={handleCopy} 
              onReset={handleReset} 
            />
          ) : (
            <UploadPrompt />
          )}
        </div>

        {/* Parsing Session Analytics Box */}
        <ParsingAnalytics isParsing={isParsing} parseStats={parseStats} />
      </div>

      <DropOverlay isDragging={isDragging} />
    </div>
  );
}
