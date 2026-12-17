import { createBrowserRouter } from 'react-router';
import { AppShell } from './AppShell';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { DecksScreen } from './screens/DecksScreen';
import { PlayScreen } from './screens/PlayScreen';

export const router = createBrowserRouter([
    {
        path: '/',
        element: <AppShell />,
        children: [
            { index: true, element: <WelcomeScreen /> },
            { path: 'decks', element: <DecksScreen /> },
            { path: 'play', element: <PlayScreen /> },
        ],
    },
]);
