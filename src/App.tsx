import { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import { router } from './app/router';
import { audioService } from './services/audioService';
import { initFullscreenEscapeLock } from './utils/fullscreen';

initFullscreenEscapeLock();

function App() {
    useEffect(() => {
        const handleGlobalClick = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            const buttonElement = target?.closest('button, [role="button"]');

            if (buttonElement && !buttonElement.hasAttribute('disabled')) {
                audioService.play('CLICK');
            }
        };

        document.body.addEventListener('click', handleGlobalClick, true);
        return () => {
            document.body.removeEventListener('click', handleGlobalClick, true);
        };
    }, []);

    return <RouterProvider router={router} />;
}

export default App;
