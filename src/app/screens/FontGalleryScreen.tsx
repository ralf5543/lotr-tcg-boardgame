import { Navigate } from 'react-router';
import { FontGallery } from '../../views/FontGallery';
import { homePath } from '../paths';
import { useNativeCursorOutsidePlay } from '../AppShell';

export function FontGalleryScreen() {
    useNativeCursorOutsidePlay();
    if (!import.meta.env.DEV) {
        return <Navigate to={homePath()} replace />;
    }
    return <FontGallery />;
}
