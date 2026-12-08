import type { SupportedLanguage } from '../languages';
import { CHROME_MESSAGES, type ChromeMessages } from './chrome';
import {
    DECK_BUILDER_MESSAGES,
    type DeckBuilderMessages,
} from './deckBuilder';
import {
    TARGETING_MESSAGES,
    type TargetingMessages,
} from './targeting';

/** Chaînes d’interface (chrome). Les consignes moteur arriveront plus tard. */
export type UiMessages = {
    chrome: ChromeMessages;
    targeting: TargetingMessages;
    deckBuilder: DeckBuilderMessages;
    options: {
        title: string;
        close: string;
        closeAria: string;
        categoriesAria: string;
        tabs: {
            display: string;
            audio: string;
            language: string;
            account: string;
        };
        display: {
            title: string;
            hint: string;
            fullscreen: string;
            fullscreenHint: string;
            laterNote: string;
        };
        audio: {
            title: string;
            hint: string;
            music: string;
            musicHint: string;
            master: string;
            musicVolume: string;
            sfx: string;
        };
        language: {
            title: string;
            hint: string;
            ui: string;
            cards: string;
            cardsHint: string;
        };
        account: {
            title: string;
            hint: string;
            signedInAs: string;
            email: string;
            password: string;
            passwordHint: string;
            showPassword: string;
            hidePassword: string;
            login: string;
            register: string;
            validate: string;
            logout: string;
            continueGoogle: string;
            registerGoogle: string;
            useEmail: string;
            switchToLogin: string;
            switchToRegister: string;
            loginRequired: string;
            verifyHint: string;
            verifyCode: string;
            verifySubmit: string;
            resendCode: string;
            resendSent: string;
            verifyBack: string;
            forgotPassword: string;
            forgotHint: string;
            forgotSubmit: string;
            forgotSentHint: string;
            resetHint: string;
            resetPassword: string;
            resetPasswordConfirm: string;
            resetSubmit: string;
            passwordMismatch: string;
            changePasswordTitle: string;
            currentPassword: string;
            newPassword: string;
            confirmPassword: string;
            changePasswordSubmit: string;
            changePasswordSaved: string;
            displayName: string;
            displayNameHint: string;
            displayNamePlaceholder: string;
            avatar: string;
            avatarOption: string;
            saveProfile: string;
            profileSaved: string;
            profileSaveFailed: string;
            profileUnsavedHint: string;
            contacts: string;
            contactsHint: string;
            contactsPanel: {
                title: string;
                back: string;
                addLabel: string;
                addPlaceholder: string;
                addSubmit: string;
                empty: string;
                acceptedTitle: string;
                incomingTitle: string;
                outgoingTitle: string;
                accept: string;
                decline: string;
                cancelRequest: string;
                remove: string;
                unnamed: string;
                /** Toast demande reçue — `{name}`. */
                inviteReceived: string;
                /** Toast acceptation — `{name}`. */
                inviteAccepted: string;
                /** Lien sous le toast → Options / Contacts. */
                manageListLink: string;
                dismissAria: string;
                errors: {
                    INVALID_EMAIL: string;
                    NOT_FOUND: string;
                    SELF: string;
                    ALREADY_FRIENDS: string;
                    ALREADY_PENDING: string;
                    ALREADY_PENDING_THEM: string;
                    UNKNOWN: string;
                };
            };
            decks: string;
            decksHint: string;
            soon: string;
            errors: {
                INVALID_EMAIL: string;
                WEAK_PASSWORD: string;
                EMAIL_TAKEN: string;
                INVALID_CREDENTIALS: string;
                EMAIL_NOT_VERIFIED: string;
                INVALID_CODE: string;
                CODE_EXPIRED: string;
                RATE_LIMITED: string;
                PENDING_NOT_FOUND: string;
                MAIL_NOT_CONFIGURED: string;
                MAIL_SEND_FAILED: string;
                WRONG_PASSWORD: string;
                NO_PASSWORD: string;
                GOOGLE_AUTH_FAILED: string;
                NETWORK: string;
                API_UNAVAILABLE: string;
                UNKNOWN: string;
            };
        };
        quit: string;
        quitPrompt: string;
        cancel: string;
        confirm: string;
    };
    dock: {
        hand: string;
        sites: string;
        options: string;
    };
    welcome: {
        menuAria: string;
        collection: string;
        play: string;
        login: string;
        register: string;
        welcomeBack: string;
        /** Suite de l’encart : libellé avec `{name}` pour le deck actif. */
        activeDeck: string;
        noActiveDeck: string;
        create: string;
        join: string;
        playWithDeck: string;
        playWithPrecon: string;
        selectPreconDeck: string;
        /** Rappel avec `{name}` du starter choisi. */
        preconDeck: string;
        noPreconDeck: string;
        needPreconDeck: string;
        playVsBot: string;
        botOpponentLabel: string;
        chooseBotDeck: string;
        launchBotMatch: string;
        tutorial: string;
        soon: string;
        myDecks: string;
        noDecksHint: string;
        needActiveDeck: string;
        /** Hors connexion : jouer avec un deck perso. */
        needAccountForCustomDeck: string;
        needBotDeck: string;
        /** BOT hors connexion : deck du joueur (starters). */
        yourDeckLabel: string;
        devTools: string;
        devDeckBuilder: string;
        devBotMatch: string;
        devArtifactPreset: string;
        devCard1C20Preset: string;
    };
    match: {
        connecting: string;
        seatTaken: string;
        matchFull: string;
        notFound: string;
        joinFailed: string;
        backHome: string;
        creating: string;
        joining: string;
        codeLabel: string;
        codeHint: string;
        copyCode: string;
        copied: string;
        /** Libellé sélection : copier un message pour un contact. */
        copyForContact: string;
        copyForContactHint: string;
        /** Message presse-papiers avec `{name}` et `{code}`. */
        copyMessageTemplate: string;
        /** Confirmation avec `{name}`. */
        copiedFor: string;
        noContactsYet: string;
        enterMatch: string;
        waitingOpponent: string;
        opponentJoined: string;
        cancelHostPrompt: string;
        cannotJoinOwn: string;
        joinCodeLabel: string;
        joinCodePlaceholder: string;
        joinSubmit: string;
        invalidCode: string;
        deckLabel: string;
        cancel: string;
    };
    contactsChat: {
        fabAria: string;
        onlineCountAria: string;
        unreadBadgeAria: string;
        listTitle: string;
        listEmpty: string;
        online: string;
        offline: string;
        openChatAria: string;
        chatWith: string;
        placeholder: string;
        send: string;
        closeChat: string;
        closeList: string;
    };
};

type UiBase = Omit<UiMessages, 'chrome' | 'targeting' | 'deckBuilder'>;

const fr: UiBase = {
    options: {
        title: 'Options',
        close: 'Fermer',
        closeAria: 'Fermer',
        categoriesAria: 'Catégories',
        tabs: {
            display: 'Affichage',
            audio: 'Son',
            language: 'Langue',
            account: 'Compte',
        },
        display: {
            title: 'Affichage',
            hint: 'Le plateau est déjà proportionnel : pas de choix de résolution pour l’instant.',
            fullscreen: 'Plein écran',
            fullscreenHint: 'Échap n’en sort plus — décochez ici',
            laterNote:
                'Plus tard : cadre décoratif autour du plateau (effet type Hearthstone sur grands écrans), sans toucher à l’échelle du jeu.',
        },
        audio: {
            title: 'Son',
            hint: 'Réglages locaux — pas encore reliés au moteur audio.',
            music: 'Musique',
            musicHint: 'Pas de piste pour l’instant',
            master: 'Volume global',
            musicVolume: 'Musique',
            sfx: 'Effets sonores',
        },
        language: {
            title: 'Langue',
            hint: 'Interface et textes de cartes sont indépendants.',
            ui: 'Langue de l’interface',
            cards: 'Langue des cartes',
            cardsHint: 'Titres, lore et gametext affichés',
        },
        account: {
            title: 'Compte',
            hint: 'Connectez-vous pour jouer en ligne et retrouver vos decks sur n’importe quel appareil.',
            signedInAs: 'Connecté : {email}',
            email: 'E-mail',
            password: 'Mot de passe',
            passwordHint:
                'Au moins 8 caractères, avec une lettre, un chiffre et un caractère spécial (!?@#…).',
            showPassword: 'Afficher le mot de passe',
            hidePassword: 'Masquer le mot de passe',
            login: 'Se connecter',
            register: 'Créer un compte',
            validate: 'Valider',
            logout: 'Se déconnecter',
            continueGoogle: 'Continuer avec Google',
            registerGoogle: 'S’inscrire avec Google',
            useEmail: 'Utiliser une adresse e-mail',
            switchToLogin: 'Déjà un compte ? Se connecter',
            switchToRegister: 'Pas encore de compte ? S’inscrire',
            loginRequired: 'Connectez-vous pour créer ou rejoindre une partie.',
            verifyHint:
                'Un code a été envoyé à {email}. Saisissez-le pour finaliser l’inscription.',
            verifyCode: 'Code de vérification',
            verifySubmit: 'Valider le code',
            resendCode: 'Renvoyer le code',
            resendSent: 'Un nouveau code a été envoyé.',
            verifyBack: 'Retour',
            forgotPassword: 'Mot de passe oublié ?',
            forgotHint:
                'Indiquez votre e-mail. Si un compte existe, un code sera envoyé.',
            forgotSubmit: 'Envoyer le code',
            forgotSentHint:
                'Si un compte existe pour {email}, un code a été envoyé.',
            resetHint:
                'Entrez le code reçu, puis choisissez un nouveau mot de passe.',
            resetPassword: 'Nouveau mot de passe',
            resetPasswordConfirm: 'Confirmer le mot de passe',
            resetSubmit: 'Valider le nouveau mot de passe',
            passwordMismatch: 'Les mots de passe ne correspondent pas.',
            changePasswordTitle: 'Changer le mot de passe',
            currentPassword: 'Mot de passe actuel',
            newPassword: 'Nouveau mot de passe',
            confirmPassword: 'Confirmer le nouveau mot de passe',
            changePasswordSubmit: 'Mettre à jour le mot de passe',
            changePasswordSaved: 'Mot de passe mis à jour.',
            displayName: 'Nom affiché',
            displayNameHint: 'Visible en partie (journal, bandeau…)',
            displayNamePlaceholder: 'Votre nom',
            avatar: 'Avatar',
            avatarOption: 'Avatar {n}',
            saveProfile: 'Enregistrer les modifications',
            profileSaved: 'Profil enregistré.',
            profileSaveFailed: 'Impossible d’enregistrer le profil.',
            profileUnsavedHint: 'Modifications non enregistrées.',
            contacts: 'Contacts',
            contactsHint: 'Gérer la liste de contacts',
            contactsPanel: {
                title: 'Contacts',
                back: 'Retour',
                addLabel: 'Ajouter par e-mail',
                addPlaceholder: 'ami@exemple.com',
                addSubmit: 'Envoyer la demande',
                empty: 'Aucun contact pour l’instant.',
                acceptedTitle: 'Contacts',
                incomingTitle: 'Demandes reçues',
                outgoingTitle: 'Demandes envoyées',
                accept: 'Accepter',
                decline: 'Refuser',
                cancelRequest: 'Annuler',
                remove: 'Retirer',
                unnamed: 'Joueur',
                inviteReceived: '{name} souhaite vous ajouter en contact.',
                inviteAccepted: '{name} a accepté votre invitation.',
                manageListLink: 'Gérer ma liste de contacts',
                dismissAria: 'Fermer',
                errors: {
                    INVALID_EMAIL: 'Adresse e-mail invalide.',
                    NOT_FOUND: 'Aucun compte avec cet e-mail.',
                    SELF: 'Vous ne pouvez pas vous ajouter.',
                    ALREADY_FRIENDS: 'Déjà dans vos contacts.',
                    ALREADY_PENDING: 'Demande déjà envoyée.',
                    ALREADY_PENDING_THEM:
                        'Cette personne vous a déjà envoyé une demande.',
                    UNKNOWN: 'Une erreur est survenue.',
                },
            },
            decks: 'Mes decks',
            decksHint: 'Gérer la liste de decks',
            soon: 'bientôt',
            errors: {
                INVALID_EMAIL: 'Adresse e-mail invalide.',
                WEAK_PASSWORD:
                    'Mot de passe insuffisant : 8 caractères minimum, avec au moins une lettre, un chiffre et un caractère spécial (!?@#…).',
                EMAIL_TAKEN: 'Un compte existe déjà avec cet e-mail.',
                INVALID_CREDENTIALS: 'E-mail ou mot de passe incorrect.',
                EMAIL_NOT_VERIFIED:
                    'Validez d’abord le code reçu par e-mail.',
                INVALID_CODE: 'Code incorrect.',
                CODE_EXPIRED:
                    'Code expiré — renvoyez un code ou recommencez.',
                RATE_LIMITED: 'Patientez une minute avant de renvoyer un code.',
                PENDING_NOT_FOUND:
                    'Aucune inscription en cours pour cet e-mail.',
                MAIL_NOT_CONFIGURED:
                    'Envoi d’e-mail non configuré sur le serveur.',
                MAIL_SEND_FAILED:
                    'Impossible d’envoyer l’e-mail. Réessayez plus tard.',
                WRONG_PASSWORD: 'Mot de passe actuel incorrect.',
                NO_PASSWORD:
                    'Ce compte n’a pas de mot de passe (connexion Google).',
                GOOGLE_AUTH_FAILED: 'Connexion Google impossible.',
                NETWORK: 'Serveur injoignable. Réessayez.',
                API_UNAVAILABLE:
                    'Le service de compte ne répond pas (configuration serveur). Réessayez plus tard.',
                UNKNOWN: 'Impossible de finaliser — vérifiez vos infos ou réessayez.',
            },
        },
        quit: 'Retour à l’accueil',
        quitPrompt: 'Quitter la partie et revenir à l’accueil ?',
        cancel: 'Annuler',
        confirm: 'Confirmer',
    },
    dock: {
        hand: 'Votre main',
        sites: 'Sites',
        options: 'Options',
    },
    welcome: {
        menuAria: 'Menu principal',
        collection: 'Ma collection',
        play: 'Lancer une partie',
        login: 'Me connecter',
        register: 'Créer un compte',
        welcomeBack: 'Bienvenue {name}.',
        activeDeck: 'Deck actif : {name}',
        noActiveDeck: 'Aucun deck actif',
        create: 'Créer une partie',
        join: 'Rejoindre une partie',
        playWithDeck: 'Jouer avec votre deck actif',
        playWithPrecon: 'Jouer avec un deck préconstruit',
        selectPreconDeck: 'Sélectionner un deck préconstruit',
        preconDeck: 'Deck : {name}',
        noPreconDeck: 'Aucun deck préconstruit sélectionné',
        needPreconDeck:
            'Sélectionnez un deck préconstruit avant de jouer.',
        playVsBot: 'Jouer contre un BOT',
        botOpponentLabel: 'Deck utilisé par le BOT :',
        chooseBotDeck: 'Choisir un deck',
        launchBotMatch: 'Lancer la partie contre le BOT',
        tutorial: 'Tutoriel',
        soon: 'Bientôt',
        myDecks: 'Mes decks',
        noDecksHint:
            'Aucun deck sur ce compte — ouvrez Mes decks pour en ajouter ou importer un code.',
        needActiveDeck:
            'Choisissez un deck actif dans Mes decks avant de jouer.',
        needAccountForCustomDeck:
            'Créez un compte ou connectez-vous pour jouer avec un deck personnalisé.',
        needBotDeck: 'Choisissez un deck pour le BOT.',
        yourDeckLabel: 'Votre deck :',
        devTools: 'Outils DEV',
        devDeckBuilder: 'Ouvrir le builder',
        devBotMatch: 'Lancer une partie BOT locale',
        devArtifactPreset: 'Preset : calques artefacts',
        devCard1C20Preset: 'Preset : 1C20 rendu',
    },
    match: {
        connecting: 'Connexion à la partie…',
        seatTaken: 'Ce siège est déjà pris.',
        matchFull: 'Cette partie est complète.',
        notFound: 'Partie introuvable.',
        joinFailed: 'Impossible de rejoindre la partie.',
        backHome: 'Retour à l’accueil',
        creating: 'Création de la partie…',
        joining: 'Entrée en cours…',
        codeLabel: 'Code de partie',
        codeHint: 'Code à transmettre',
        copyCode: 'Copier le code',
        copied: 'Copié',
        copyForContact: 'Copier pour un contact',
        copyForContactHint: 'Prépare un message avec le code à coller ailleurs.',
        copyMessageTemplate:
            'Salut {name} ! Voici le code pour rejoindre ma partie LOTR TCG : {code}',
        copiedFor: 'Message copié pour {name}',
        noContactsYet:
            'Aucun contact pour l’instant — ajoutez-en dans Options → Compte.',
        enterMatch: 'Entrer dans la partie',
        waitingOpponent: 'En attente de l’adversaire…',
        opponentJoined: 'Adversaire connecté — entrée…',
        cancelHostPrompt:
            'Quitter l’attente annulera la partie : le code ne sera plus utilisable. Continuer ?',
        cannotJoinOwn: 'Vous êtes déjà l’hôte de cette partie.',
        joinCodeLabel: 'Code de la partie',
        joinCodePlaceholder: 'Collez le code reçu',
        joinSubmit: 'Rejoindre la partie',
        invalidCode: 'Code invalide.',
        deckLabel: 'Votre deck',
        cancel: 'Retour',
    },
    contactsChat: {
        fabAria: 'Liste de contacts',
        onlineCountAria: '{n} contacts en ligne',
        unreadBadgeAria: '{n} messages non lus',
        listTitle: 'Contacts',
        listEmpty: 'Aucun contact pour l’instant.',
        online: 'En ligne',
        offline: 'Hors ligne',
        openChatAria: 'Discuter avec {name}',
        chatWith: 'Discussion avec {name}',
        placeholder: 'Votre message…',
        send: 'Envoyer',
        closeChat: 'Fermer la discussion',
        closeList: 'Fermer la liste',
    },
};

const en: UiBase = {
    options: {
        title: 'Options',
        close: 'Close',
        closeAria: 'Close',
        categoriesAria: 'Categories',
        tabs: {
            display: 'Display',
            audio: 'Sound',
            language: 'Language',
            account: 'Account',
        },
        display: {
            title: 'Display',
            hint: 'The board already scales proportionally: no resolution choice for now.',
            fullscreen: 'Fullscreen',
            fullscreenHint: 'Escape no longer exits — uncheck here',
            laterNote:
                'Later: decorative frame around the board (Hearthstone-style on large screens), without changing the game scale.',
        },
        audio: {
            title: 'Sound',
            hint: 'Local settings — not wired to the audio engine yet.',
            music: 'Music',
            musicHint: 'No track yet',
            master: 'Master volume',
            musicVolume: 'Music',
            sfx: 'Sound effects',
        },
        language: {
            title: 'Language',
            hint: 'Interface and card text are independent.',
            ui: 'Interface language',
            cards: 'Card language',
            cardsHint: 'Displayed titles, lore and gametext',
        },
        account: {
            title: 'Account',
            hint: 'Sign in to play online and keep your decks on any device.',
            signedInAs: 'Signed in as {email}',
            email: 'Email',
            password: 'Password',
            passwordHint:
                'At least 8 characters, including a letter, a digit and a special character (!?@#…).',
            showPassword: 'Show password',
            hidePassword: 'Hide password',
            login: 'Sign in',
            register: 'Create account',
            validate: 'Confirm',
            logout: 'Sign out',
            continueGoogle: 'Continue with Google',
            registerGoogle: 'Sign up with Google',
            useEmail: 'Use an email address',
            switchToLogin: 'Already have an account? Sign in',
            switchToRegister: 'No account yet? Register',
            loginRequired: 'Sign in to create or join a match.',
            verifyHint:
                'A code was sent to {email}. Enter it to finish creating your account.',
            verifyCode: 'Verification code',
            verifySubmit: 'Confirm code',
            resendCode: 'Resend code',
            resendSent: 'A new code has been sent.',
            verifyBack: 'Back',
            forgotPassword: 'Forgot password?',
            forgotHint:
                'Enter your email. If an account exists, a code will be sent.',
            forgotSubmit: 'Send code',
            forgotSentHint:
                'If an account exists for {email}, a code has been sent.',
            resetHint: 'Enter the code you received, then choose a new password.',
            resetPassword: 'New password',
            resetPasswordConfirm: 'Confirm password',
            resetSubmit: 'Confirm new password',
            passwordMismatch: 'Passwords do not match.',
            changePasswordTitle: 'Change password',
            currentPassword: 'Current password',
            newPassword: 'New password',
            confirmPassword: 'Confirm new password',
            changePasswordSubmit: 'Update password',
            changePasswordSaved: 'Password updated.',
            displayName: 'Display name',
            displayNameHint: 'Shown in-game (log, banner…)',
            displayNamePlaceholder: 'Your name',
            avatar: 'Avatar',
            avatarOption: 'Avatar {n}',
            saveProfile: 'Save changes',
            profileSaved: 'Profile saved.',
            profileSaveFailed: 'Could not save profile.',
            profileUnsavedHint: 'Unsaved changes.',
            contacts: 'Contacts',
            contactsHint: 'Manage your contacts list',
            contactsPanel: {
                title: 'Contacts',
                back: 'Back',
                addLabel: 'Add by email',
                addPlaceholder: 'friend@example.com',
                addSubmit: 'Send request',
                empty: 'No contacts yet.',
                acceptedTitle: 'Contacts',
                incomingTitle: 'Incoming requests',
                outgoingTitle: 'Outgoing requests',
                accept: 'Accept',
                decline: 'Decline',
                cancelRequest: 'Cancel',
                remove: 'Remove',
                unnamed: 'Player',
                inviteReceived: '{name} wants to add you as a contact.',
                inviteAccepted: '{name} accepted your invitation.',
                manageListLink: 'Manage my contacts list',
                dismissAria: 'Dismiss',
                errors: {
                    INVALID_EMAIL: 'Invalid email address.',
                    NOT_FOUND: 'No account with this email.',
                    SELF: 'You cannot add yourself.',
                    ALREADY_FRIENDS: 'Already in your contacts.',
                    ALREADY_PENDING: 'Request already sent.',
                    ALREADY_PENDING_THEM:
                        'This person already sent you a request.',
                    UNKNOWN: 'Something went wrong.',
                },
            },
            decks: 'My decks',
            decksHint: 'Manage your deck list',
            soon: 'coming soon',
            errors: {
                INVALID_EMAIL: 'Invalid email address.',
                WEAK_PASSWORD:
                    'Password too weak: min. 8 characters, with at least one letter, one digit and one special character (!?@#…).',
                EMAIL_TAKEN: 'An account already exists with this email.',
                INVALID_CREDENTIALS: 'Incorrect email or password.',
                EMAIL_NOT_VERIFIED:
                    'Confirm the code from your email first.',
                INVALID_CODE: 'Incorrect code.',
                CODE_EXPIRED:
                    'Code expired — resend a code or try again.',
                RATE_LIMITED: 'Wait one minute before requesting another code.',
                PENDING_NOT_FOUND: 'No pending registration for this email.',
                MAIL_NOT_CONFIGURED:
                    'Email sending is not configured on the server.',
                MAIL_SEND_FAILED:
                    'Could not send the email. Try again later.',
                WRONG_PASSWORD: 'Current password is incorrect.',
                NO_PASSWORD:
                    'This account has no password (Google sign-in).',
                GOOGLE_AUTH_FAILED: 'Google sign-in failed.',
                NETWORK: 'Server unreachable. Try again.',
                API_UNAVAILABLE:
                    'The account service is unavailable (server config). Try again later.',
                UNKNOWN:
                    'Could not finish — check your details or try again.',
            },
        },
        quit: 'Back to home',
        quitPrompt: 'Leave the match and return to home?',
        cancel: 'Cancel',
        confirm: 'Confirm',
    },
    dock: {
        hand: 'Your hand',
        sites: 'Sites',
        options: 'Options',
    },
    welcome: {
        menuAria: 'Main menu',
        collection: 'My collection',
        play: 'Start a match',
        login: 'Sign in',
        register: 'Create account',
        welcomeBack: 'Welcome {name}.',
        activeDeck: 'Active deck: {name}',
        noActiveDeck: 'No active deck',
        create: 'Create a match',
        join: 'Join a match',
        playWithDeck: 'Play with your active deck',
        playWithPrecon: 'Play with a preconstructed deck',
        selectPreconDeck: 'Select a preconstructed deck',
        preconDeck: 'Deck: {name}',
        noPreconDeck: 'No preconstructed deck selected',
        needPreconDeck: 'Select a preconstructed deck before playing.',
        playVsBot: 'Play against a BOT',
        botOpponentLabel: 'Deck used by the BOT:',
        chooseBotDeck: 'Choose a deck',
        launchBotMatch: 'Start the match against the BOT',
        tutorial: 'Tutorial',
        soon: 'Coming soon',
        myDecks: 'My decks',
        noDecksHint:
            'No decks on this account — open My decks to add one or import a code.',
        needActiveDeck: 'Pick an active deck in My decks before playing.',
        needAccountForCustomDeck:
            'Create an account or sign in to play with a custom deck.',
        needBotDeck: 'Choose a deck for the BOT.',
        yourDeckLabel: 'Your deck:',
        devTools: 'DEV tools',
        devDeckBuilder: 'Open deck builder',
        devBotMatch: 'Start a local BOT match',
        devArtifactPreset: 'Preset: artifact overlays',
        devCard1C20Preset: 'Preset: 1C20 render',
    },
    match: {
        connecting: 'Connecting to the match…',
        seatTaken: 'This seat is already taken.',
        matchFull: 'This match is full.',
        notFound: 'Match not found.',
        joinFailed: 'Could not join the match.',
        backHome: 'Back to home',
        creating: 'Creating the match…',
        joining: 'Joining…',
        codeLabel: 'Match code',
        codeHint: 'Code to share',
        copyCode: 'Copy code',
        copied: 'Copied',
        copyForContact: 'Copy for a contact',
        copyForContactHint: 'Prepares a message with the code to paste elsewhere.',
        copyMessageTemplate:
            'Hi {name}! Here is the code to join my LOTR TCG match: {code}',
        copiedFor: 'Message copied for {name}',
        noContactsYet:
            'No contacts yet — add some in Options → Account.',
        enterMatch: 'Enter the match',
        waitingOpponent: 'Waiting for opponent…',
        opponentJoined: 'Opponent joined — entering…',
        cancelHostPrompt:
            'Leaving will cancel the match: the code will no longer work. Continue?',
        cannotJoinOwn: 'You are already the host of this match.',
        joinCodeLabel: 'Match code',
        joinCodePlaceholder: 'Paste the code you received',
        joinSubmit: 'Join the match',
        invalidCode: 'Invalid code.',
        deckLabel: 'Your deck',
        cancel: 'Back',
    },
    contactsChat: {
        fabAria: 'Contacts list',
        onlineCountAria: '{n} contacts online',
        unreadBadgeAria: '{n} unread messages',
        listTitle: 'Contacts',
        listEmpty: 'No contacts yet.',
        online: 'Online',
        offline: 'Offline',
        openChatAria: 'Chat with {name}',
        chatWith: 'Chat with {name}',
        placeholder: 'Your message…',
        send: 'Send',
        closeChat: 'Close chat',
        closeList: 'Close list',
    },
};

const de: UiBase = {
    options: {
        title: 'Optionen',
        close: 'Schließen',
        closeAria: 'Schließen',
        categoriesAria: 'Kategorien',
        tabs: {
            display: 'Anzeige',
            audio: 'Ton',
            language: 'Sprache',
            account: 'Konto',
        },
        display: {
            title: 'Anzeige',
            hint: 'Das Spielfeld skaliert bereits proportional: vorerst keine Auflösungswahl.',
            fullscreen: 'Vollbild',
            fullscreenHint: 'Escape beendet es nicht mehr — hier abwählen',
            laterNote:
                'Später: dekorativer Rahmen um das Spielfeld (Hearthstone-Stil auf großen Bildschirmen), ohne die Spielskala zu ändern.',
        },
        audio: {
            title: 'Ton',
            hint: 'Lokale Einstellungen — noch nicht mit der Audio-Engine verbunden.',
            music: 'Musik',
            musicHint: 'Noch kein Titel',
            master: 'Gesamtlautstärke',
            musicVolume: 'Musik',
            sfx: 'Soundeffekte',
        },
        language: {
            title: 'Sprache',
            hint: 'Oberfläche und Kartentexte sind unabhängig.',
            ui: 'Sprache der Oberfläche',
            cards: 'Sprache der Karten',
            cardsHint: 'Angezeigte Titel, Lore und Spieltext',
        },
        account: {
            title: 'Konto',
            hint: 'Melde dich an, um online zu spielen und deine Decks auf jedem Gerät zu behalten.',
            signedInAs: 'Angemeldet: {email}',
            email: 'E-Mail',
            password: 'Passwort',
            passwordHint:
                'Mindestens 8 Zeichen, mit einem Buchstaben, einer Ziffer und einem Sonderzeichen (!?@#…).',
            showPassword: 'Passwort anzeigen',
            hidePassword: 'Passwort verbergen',
            login: 'Anmelden',
            register: 'Konto erstellen',
            validate: 'Bestätigen',
            logout: 'Abmelden',
            continueGoogle: 'Weiter mit Google',
            registerGoogle: 'Mit Google registrieren',
            useEmail: 'E-Mail-Adresse verwenden',
            switchToLogin: 'Schon ein Konto? Anmelden',
            switchToRegister: 'Noch kein Konto? Registrieren',
            loginRequired:
                'Melde dich an, um eine Partie zu erstellen oder beizutreten.',
            verifyHint:
                'Ein Code wurde an {email} gesendet. Gib ihn ein, um die Registrierung abzuschließen.',
            verifyCode: 'Bestätigungscode',
            verifySubmit: 'Code bestätigen',
            resendCode: 'Code erneut senden',
            resendSent: 'Ein neuer Code wurde gesendet.',
            verifyBack: 'Zurück',
            forgotPassword: 'Passwort vergessen?',
            forgotHint:
                'Gib deine E-Mail ein. Wenn ein Konto existiert, wird ein Code gesendet.',
            forgotSubmit: 'Code senden',
            forgotSentHint:
                'Wenn ein Konto für {email} existiert, wurde ein Code gesendet.',
            resetHint:
                'Gib den erhaltenen Code ein und wähle ein neues Passwort.',
            resetPassword: 'Neues Passwort',
            resetPasswordConfirm: 'Passwort bestätigen',
            resetSubmit: 'Neues Passwort bestätigen',
            passwordMismatch: 'Die Passwörter stimmen nicht überein.',
            changePasswordTitle: 'Passwort ändern',
            currentPassword: 'Aktuelles Passwort',
            newPassword: 'Neues Passwort',
            confirmPassword: 'Neues Passwort bestätigen',
            changePasswordSubmit: 'Passwort aktualisieren',
            changePasswordSaved: 'Passwort aktualisiert.',
            displayName: 'Anzeigename',
            displayNameHint: 'Im Spiel sichtbar (Log, Banner…)',
            displayNamePlaceholder: 'Dein Name',
            avatar: 'Avatar',
            avatarOption: 'Avatar {n}',
            saveProfile: 'Änderungen speichern',
            profileSaved: 'Profil gespeichert.',
            profileSaveFailed: 'Profil konnte nicht gespeichert werden.',
            profileUnsavedHint: 'Ungespeicherte Änderungen.',
            contacts: 'Kontakte',
            contactsHint: 'Kontaktliste verwalten',
            contactsPanel: {
                title: 'Kontakte',
                back: 'Zurück',
                addLabel: 'Per E-Mail hinzufügen',
                addPlaceholder: 'freund@beispiel.com',
                addSubmit: 'Anfrage senden',
                empty: 'Noch keine Kontakte.',
                acceptedTitle: 'Kontakte',
                incomingTitle: 'Eingehende Anfragen',
                outgoingTitle: 'Gesendete Anfragen',
                accept: 'Annehmen',
                decline: 'Ablehnen',
                cancelRequest: 'Abbrechen',
                remove: 'Entfernen',
                unnamed: 'Spieler',
                inviteReceived: '{name} möchte dich als Kontakt hinzufügen.',
                inviteAccepted: '{name} hat deine Einladung angenommen.',
                manageListLink: 'Meine Kontaktliste verwalten',
                dismissAria: 'Schließen',
                errors: {
                    INVALID_EMAIL: 'Ungültige E-Mail-Adresse.',
                    NOT_FOUND: 'Kein Konto mit dieser E-Mail.',
                    SELF: 'Du kannst dich nicht selbst hinzufügen.',
                    ALREADY_FRIENDS: 'Bereits in deinen Kontakten.',
                    ALREADY_PENDING: 'Anfrage bereits gesendet.',
                    ALREADY_PENDING_THEM:
                        'Diese Person hat dir bereits eine Anfrage gesendet.',
                    UNKNOWN: 'Etwas ist schiefgelaufen.',
                },
            },
            decks: 'Meine Decks',
            decksHint: 'Deckliste verwalten',
            soon: 'demnächst',
            errors: {
                INVALID_EMAIL: 'Ungültige E-Mail-Adresse.',
                WEAK_PASSWORD:
                    'Passwort zu schwach: mind. 8 Zeichen, mit mindestens einem Buchstaben, einer Ziffer und einem Sonderzeichen (!?@#…).',
                EMAIL_TAKEN: 'Mit dieser E-Mail existiert bereits ein Konto.',
                INVALID_CREDENTIALS: 'E-Mail oder Passwort falsch.',
                EMAIL_NOT_VERIFIED:
                    'Bestätige zuerst den Code aus deiner E-Mail.',
                INVALID_CODE: 'Falscher Code.',
                CODE_EXPIRED:
                    'Code abgelaufen — Code erneut senden oder erneut versuchen.',
                RATE_LIMITED:
                    'Bitte eine Minute warten, bevor du einen neuen Code anforderst.',
                PENDING_NOT_FOUND:
                    'Keine laufende Registrierung für diese E-Mail.',
                MAIL_NOT_CONFIGURED:
                    'E-Mail-Versand ist auf dem Server nicht konfiguriert.',
                MAIL_SEND_FAILED:
                    'E-Mail konnte nicht gesendet werden. Später erneut versuchen.',
                WRONG_PASSWORD: 'Aktuelles Passwort ist falsch.',
                NO_PASSWORD:
                    'Dieses Konto hat kein Passwort (Google-Anmeldung).',
                GOOGLE_AUTH_FAILED: 'Google-Anmeldung fehlgeschlagen.',
                NETWORK: 'Server unerreichbar. Bitte erneut versuchen.',
                API_UNAVAILABLE:
                    'Kontodienst antwortet nicht (Serverkonfiguration). Bitte später erneut versuchen.',
                UNKNOWN:
                    'Abschluss nicht möglich — Angaben prüfen oder erneut versuchen.',
            },
        },
        quit: 'Zurück zum Start',
        quitPrompt: 'Partie verlassen und zum Startbildschirm?',
        cancel: 'Abbrechen',
        confirm: 'Bestätigen',
    },
    dock: {
        hand: 'Deine Hand',
        sites: 'Orte',
        options: 'Optionen',
    },
    welcome: {
        menuAria: 'Hauptmenü',
        collection: 'Meine Sammlung',
        play: 'Partie starten',
        login: 'Anmelden',
        register: 'Konto erstellen',
        welcomeBack: 'Willkommen, {name}.',
        activeDeck: 'Aktives Deck: {name}',
        noActiveDeck: 'Kein aktives Deck',
        create: 'Partie erstellen',
        join: 'Einer Partie beitreten',
        playWithDeck: 'Mit deinem aktiven Deck spielen',
        playWithPrecon: 'Mit einem Fertigdeck spielen',
        selectPreconDeck: 'Fertigdeck auswählen',
        preconDeck: 'Deck: {name}',
        noPreconDeck: 'Kein Fertigdeck ausgewählt',
        needPreconDeck: 'Wähle ein Fertigdeck, bevor du spielst.',
        playVsBot: 'Gegen einen BOT spielen',
        botOpponentLabel: 'Deck des BOT:',
        chooseBotDeck: 'Deck wählen',
        launchBotMatch: 'Partie gegen den BOT starten',
        tutorial: 'Tutorial',
        soon: 'Demnächst',
        myDecks: 'Meine Decks',
        noDecksHint:
            'Keine Decks auf diesem Konto — öffne Meine Decks, um eines hinzuzufügen oder einen Code zu importieren.',
        needActiveDeck:
            'Wähle zuerst ein aktives Deck unter Meine Decks.',
        needAccountForCustomDeck:
            'Erstelle ein Konto oder melde dich an, um mit einem eigenen Deck zu spielen.',
        needBotDeck: 'Wähle ein Deck für den BOT.',
        yourDeckLabel: 'Dein Deck:',
        devTools: 'DEV-Werkzeuge',
        devDeckBuilder: 'Deck-Builder öffnen',
        devBotMatch: 'Lokales BOT-Spiel starten',
        devArtifactPreset: 'Preset: Artefakt-Overlays',
        devCard1C20Preset: 'Preset: 1C20 Darstellung',
    },
    match: {
        connecting: 'Verbindung zur Partie…',
        seatTaken: 'Dieser Platz ist bereits belegt.',
        matchFull: 'Diese Partie ist voll.',
        notFound: 'Partie nicht gefunden.',
        joinFailed: 'Beitritt zur Partie fehlgeschlagen.',
        backHome: 'Zurück zum Start',
        creating: 'Partie wird erstellt…',
        joining: 'Beitritt läuft…',
        codeLabel: 'Partiecode',
        codeHint: 'Code zum Weitergeben',
        copyCode: 'Code kopieren',
        copied: 'Kopiert',
        copyForContact: 'Für einen Kontakt kopieren',
        copyForContactHint:
            'Bereitet eine Nachricht mit dem Code zum Einfügen vor.',
        copyMessageTemplate:
            'Hallo {name}! Hier ist der Code, um meiner LOTR-TCG-Partie beizutreten: {code}',
        copiedFor: 'Nachricht für {name} kopiert',
        noContactsYet:
            'Noch keine Kontakte — füge welche unter Optionen → Konto hinzu.',
        enterMatch: 'Zur Partie',
        waitingOpponent: 'Warte auf Gegner…',
        opponentJoined: 'Gegner da — Eintritt…',
        cancelHostPrompt:
            'Wenn du gehst, wird die Partie abgebrochen: der Code gilt nicht mehr. Weiter?',
        cannotJoinOwn: 'Du bist bereits Gastgeber dieser Partie.',
        joinCodeLabel: 'Partiecode',
        joinCodePlaceholder: 'Erhaltenen Code einfügen',
        joinSubmit: 'Der Partie beitreten',
        invalidCode: 'Ungültiger Code.',
        deckLabel: 'Dein Deck',
        cancel: 'Zurück',
    },
    contactsChat: {
        fabAria: 'Kontaktliste',
        onlineCountAria: '{n} Kontakte online',
        unreadBadgeAria: '{n} ungelesene Nachrichten',
        listTitle: 'Kontakte',
        listEmpty: 'Noch keine Kontakte.',
        online: 'Online',
        offline: 'Offline',
        openChatAria: 'Mit {name} chatten',
        chatWith: 'Chat mit {name}',
        placeholder: 'Deine Nachricht…',
        send: 'Senden',
        closeChat: 'Chat schließen',
        closeList: 'Liste schließen',
    },
};

const it: UiBase = {
    options: {
        title: 'Opzioni',
        close: 'Chiudi',
        closeAria: 'Chiudi',
        categoriesAria: 'Categorie',
        tabs: {
            display: 'Schermo',
            audio: 'Suono',
            language: 'Lingua',
            account: 'Account',
        },
        display: {
            title: 'Schermo',
            hint: 'Il tavolo è già proporzionale: per ora nessuna scelta di risoluzione.',
            fullscreen: 'Schermo intero',
            fullscreenHint: 'Esc non lo chiude più — deseleziona qui',
            laterNote:
                'Più avanti: cornice decorativa intorno al tavolo (stile Hearthstone su schermi grandi), senza cambiare la scala di gioco.',
        },
        audio: {
            title: 'Suono',
            hint: 'Impostazioni locali — non ancora collegate al motore audio.',
            music: 'Musica',
            musicHint: 'Nessuna traccia per ora',
            master: 'Volume generale',
            musicVolume: 'Musica',
            sfx: 'Effetti sonori',
        },
        language: {
            title: 'Lingua',
            hint: 'Interfaccia e testi delle carte sono indipendenti.',
            ui: 'Lingua dell’interfaccia',
            cards: 'Lingua delle carte',
            cardsHint: 'Titoli, lore e testo di gioco mostrati',
        },
        account: {
            title: 'Account',
            hint: 'Accedi per giocare online e ritrovare i tuoi mazzi su qualsiasi dispositivo.',
            signedInAs: 'Connesso: {email}',
            email: 'E-mail',
            password: 'Password',
            passwordHint:
                'Almeno 8 caratteri, con una lettera, una cifra e un carattere speciale (!?@#…).',
            showPassword: 'Mostra la password',
            hidePassword: 'Nascondi la password',
            login: 'Accedi',
            register: 'Crea un account',
            validate: 'Conferma',
            logout: 'Esci',
            continueGoogle: 'Continua con Google',
            registerGoogle: 'Registrati con Google',
            useEmail: 'Usa un indirizzo e-mail',
            switchToLogin: 'Hai già un account? Accedi',
            switchToRegister: 'Non hai un account? Registrati',
            loginRequired: 'Accedi per creare o unirti a una partita.',
            verifyHint:
                'È stato inviato un codice a {email}. Inseriscilo per completare la registrazione.',
            verifyCode: 'Codice di verifica',
            verifySubmit: 'Conferma il codice',
            resendCode: 'Invia di nuovo il codice',
            resendSent: 'È stato inviato un nuovo codice.',
            verifyBack: 'Indietro',
            forgotPassword: 'Password dimenticata?',
            forgotHint:
                'Inserisci la tua e-mail. Se esiste un account, verrà inviato un codice.',
            forgotSubmit: 'Invia il codice',
            forgotSentHint:
                'Se esiste un account per {email}, è stato inviato un codice.',
            resetHint:
                'Inserisci il codice ricevuto e scegli una nuova password.',
            resetPassword: 'Nuova password',
            resetPasswordConfirm: 'Conferma la password',
            resetSubmit: 'Conferma la nuova password',
            passwordMismatch: 'Le password non coincidono.',
            changePasswordTitle: 'Cambia password',
            currentPassword: 'Password attuale',
            newPassword: 'Nuova password',
            confirmPassword: 'Conferma la nuova password',
            changePasswordSubmit: 'Aggiorna la password',
            changePasswordSaved: 'Password aggiornata.',
            displayName: 'Nome visualizzato',
            displayNameHint: 'Visibile in partita (diario, banner…)',
            displayNamePlaceholder: 'Il tuo nome',
            avatar: 'Avatar',
            avatarOption: 'Avatar {n}',
            saveProfile: 'Salva le modifiche',
            profileSaved: 'Profilo salvato.',
            profileSaveFailed: 'Impossibile salvare il profilo.',
            profileUnsavedHint: 'Modifiche non salvate.',
            contacts: 'Contatti',
            contactsHint: 'Gestire la lista contatti',
            contactsPanel: {
                title: 'Contatti',
                back: 'Indietro',
                addLabel: 'Aggiungi per e-mail',
                addPlaceholder: 'amico@esempio.com',
                addSubmit: 'Invia richiesta',
                empty: 'Nessun contatto per ora.',
                acceptedTitle: 'Contatti',
                incomingTitle: 'Richieste ricevute',
                outgoingTitle: 'Richieste inviate',
                accept: 'Accetta',
                decline: 'Rifiuta',
                cancelRequest: 'Annulla',
                remove: 'Rimuovi',
                unnamed: 'Giocatore',
                inviteReceived: '{name} vuole aggiungerti ai contatti.',
                inviteAccepted: '{name} ha accettato il tuo invito.',
                manageListLink: 'Gestisci la mia lista contatti',
                dismissAria: 'Chiudi',
                errors: {
                    INVALID_EMAIL: 'Indirizzo e-mail non valido.',
                    NOT_FOUND: 'Nessun account con questa e-mail.',
                    SELF: 'Non puoi aggiungere te stesso.',
                    ALREADY_FRIENDS: 'Già tra i tuoi contatti.',
                    ALREADY_PENDING: 'Richiesta già inviata.',
                    ALREADY_PENDING_THEM:
                        'Questa persona ti ha già inviato una richiesta.',
                    UNKNOWN: 'Si è verificato un errore.',
                },
            },
            decks: 'I miei mazzi',
            decksHint: 'Gestire l’elenco dei mazzi',
            soon: 'presto',
            errors: {
                INVALID_EMAIL: 'Indirizzo e-mail non valido.',
                WEAK_PASSWORD:
                    'Password insufficiente: minimo 8 caratteri, con almeno una lettera, una cifra e un carattere speciale (!?@#…).',
                EMAIL_TAKEN: 'Esiste già un account con questa e-mail.',
                INVALID_CREDENTIALS: 'E-mail o password errati.',
                EMAIL_NOT_VERIFIED:
                    'Conferma prima il codice ricevuto via e-mail.',
                INVALID_CODE: 'Codice non corretto.',
                CODE_EXPIRED:
                    'Codice scaduto — richiedine uno nuovo o riprova.',
                RATE_LIMITED:
                    'Attendi un minuto prima di richiedere un altro codice.',
                PENDING_NOT_FOUND:
                    'Nessuna registrazione in corso per questa e-mail.',
                MAIL_NOT_CONFIGURED:
                    'Invio e-mail non configurato sul server.',
                MAIL_SEND_FAILED:
                    'Impossibile inviare l’e-mail. Riprova più tardi.',
                WRONG_PASSWORD: 'Password attuale non corretta.',
                NO_PASSWORD:
                    'Questo account non ha una password (accesso Google).',
                GOOGLE_AUTH_FAILED: 'Accesso con Google non riuscito.',
                NETWORK: 'Server non raggiungibile. Riprova.',
                API_UNAVAILABLE:
                    'Il servizio account non risponde (configurazione server). Riprova più tardi.',
                UNKNOWN:
                    'Impossibile completare — controlla i dati o riprova.',
            },
        },
        quit: 'Torna al menu',
        quitPrompt: 'Lasciare la partita e tornare al menu?',
        cancel: 'Annulla',
        confirm: 'Conferma',
    },
    dock: {
        hand: 'La tua mano',
        sites: 'Siti',
        options: 'Opzioni',
    },
    welcome: {
        menuAria: 'Menu principale',
        collection: 'La mia collezione',
        play: 'Avvia una partita',
        login: 'Accedi',
        register: 'Crea un account',
        welcomeBack: 'Benvenuto, {name}.',
        activeDeck: 'Mazzo attivo: {name}',
        noActiveDeck: 'Nessun mazzo attivo',
        create: 'Crea una partita',
        join: 'Unisciti a una partita',
        playWithDeck: 'Gioca con il tuo mazzo attivo',
        playWithPrecon: 'Gioca con un mazzo preconfezionato',
        selectPreconDeck: 'Seleziona un mazzo preconfezionato',
        preconDeck: 'Mazzo: {name}',
        noPreconDeck: 'Nessun mazzo preconfezionato selezionato',
        needPreconDeck:
            'Seleziona un mazzo preconfezionato prima di giocare.',
        playVsBot: 'Gioca contro un BOT',
        botOpponentLabel: 'Mazzo usato dal BOT:',
        chooseBotDeck: 'Scegli un mazzo',
        launchBotMatch: 'Avvia la partita contro il BOT',
        tutorial: 'Tutorial',
        soon: 'Presto',
        myDecks: 'I miei mazzi',
        noDecksHint:
            'Nessun mazzo su questo account — apri I miei mazzi per aggiungerne uno o importare un codice.',
        needActiveDeck:
            'Scegli un mazzo attivo in I miei mazzi prima di giocare.',
        needAccountForCustomDeck:
            'Crea un account o accedi per giocare con un mazzo personalizzato.',
        needBotDeck: 'Scegli un mazzo per il BOT.',
        yourDeckLabel: 'Il tuo mazzo:',
        devTools: 'Strumenti DEV',
        devDeckBuilder: 'Apri il builder',
        devBotMatch: 'Avvia una partita BOT locale',
        devArtifactPreset: 'Preset: overlay artefatti',
        devCard1C20Preset: 'Preset: 1C20 resa',
    },
    match: {
        connecting: 'Connessione alla partita…',
        seatTaken: 'Questo posto è già occupato.',
        matchFull: 'Questa partita è completa.',
        notFound: 'Partita non trovata.',
        joinFailed: 'Impossibile unirsi alla partita.',
        backHome: 'Torna al menu',
        creating: 'Creazione della partita…',
        joining: 'Ingresso in corso…',
        codeLabel: 'Codice partita',
        codeHint: 'Codice da trasmettere',
        copyCode: 'Copia il codice',
        copied: 'Copiato',
        copyForContact: 'Copia per un contatto',
        copyForContactHint:
            'Prepara un messaggio con il codice da incollare altrove.',
        copyMessageTemplate:
            'Ciao {name}! Ecco il codice per unirti alla mia partita LOTR TCG: {code}',
        copiedFor: 'Messaggio copiato per {name}',
        noContactsYet:
            'Nessun contatto per ora — aggiungine in Opzioni → Account.',
        enterMatch: 'Entra nella partita',
        waitingOpponent: 'In attesa dell’avversario…',
        opponentJoined: 'Avversario connesso — ingresso…',
        cancelHostPrompt:
            'Uscendo annulli la partita: il codice non sarà più valido. Continuare?',
        cannotJoinOwn: 'Sei già l’host di questa partita.',
        joinCodeLabel: 'Codice della partita',
        joinCodePlaceholder: 'Incolla il codice ricevuto',
        joinSubmit: 'Unisciti alla partita',
        invalidCode: 'Codice non valido.',
        deckLabel: 'Il tuo mazzo',
        cancel: 'Indietro',
    },
    contactsChat: {
        fabAria: 'Lista contatti',
        onlineCountAria: '{n} contatti online',
        unreadBadgeAria: '{n} messaggi non letti',
        listTitle: 'Contatti',
        listEmpty: 'Nessun contatto per ora.',
        online: 'Online',
        offline: 'Offline',
        openChatAria: 'Chatta con {name}',
        chatWith: 'Chat con {name}',
        placeholder: 'Il tuo messaggio…',
        send: 'Invia',
        closeChat: 'Chiudi chat',
        closeList: 'Chiudi lista',
    },
};

const es: UiBase = {
    options: {
        title: 'Opciones',
        close: 'Cerrar',
        closeAria: 'Cerrar',
        categoriesAria: 'Categorías',
        tabs: {
            display: 'Pantalla',
            audio: 'Sonido',
            language: 'Idioma',
            account: 'Cuenta',
        },
        display: {
            title: 'Pantalla',
            hint: 'El tablero ya escala de forma proporcional: de momento no hay elección de resolución.',
            fullscreen: 'Pantalla completa',
            fullscreenHint: 'Esc ya no sale — desmárcalo aquí',
            laterNote:
                'Más adelante: marco decorativo alrededor del tablero (estilo Hearthstone en pantallas grandes), sin cambiar la escala del juego.',
        },
        audio: {
            title: 'Sonido',
            hint: 'Ajustes locales — aún no conectados al motor de audio.',
            music: 'Música',
            musicHint: 'Sin pista por ahora',
            master: 'Volumen general',
            musicVolume: 'Música',
            sfx: 'Efectos de sonido',
        },
        language: {
            title: 'Idioma',
            hint: 'La interfaz y los textos de las cartas son independientes.',
            ui: 'Idioma de la interfaz',
            cards: 'Idioma de las cartas',
            cardsHint: 'Títulos, lore y texto de juego mostrados',
        },
        account: {
            title: 'Cuenta',
            hint: 'Inicia sesión para jugar en línea y conservar tus mazos en cualquier dispositivo.',
            signedInAs: 'Conectado: {email}',
            email: 'Correo',
            password: 'Contraseña',
            passwordHint:
                'Al menos 8 caracteres, con una letra, un dígito y un carácter especial (!?@#…).',
            showPassword: 'Mostrar la contraseña',
            hidePassword: 'Ocultar la contraseña',
            login: 'Iniciar sesión',
            register: 'Crear una cuenta',
            validate: 'Validar',
            logout: 'Cerrar sesión',
            continueGoogle: 'Continuar con Google',
            registerGoogle: 'Registrarse con Google',
            useEmail: 'Usar una dirección de correo',
            switchToLogin: '¿Ya tienes cuenta? Inicia sesión',
            switchToRegister: '¿Aún no tienes cuenta? Regístrate',
            loginRequired: 'Inicia sesión para crear o unirte a una partida.',
            verifyHint:
                'Se ha enviado un código a {email}. Introdúcelo para terminar el registro.',
            verifyCode: 'Código de verificación',
            verifySubmit: 'Validar el código',
            resendCode: 'Reenviar el código',
            resendSent: 'Se ha enviado un nuevo código.',
            verifyBack: 'Volver',
            forgotPassword: '¿Olvidaste la contraseña?',
            forgotHint:
                'Indica tu correo. Si existe una cuenta, se enviará un código.',
            forgotSubmit: 'Enviar el código',
            forgotSentHint:
                'Si existe una cuenta para {email}, se ha enviado un código.',
            resetHint:
                'Introduce el código recibido y elige una nueva contraseña.',
            resetPassword: 'Nueva contraseña',
            resetPasswordConfirm: 'Confirmar la contraseña',
            resetSubmit: 'Validar la nueva contraseña',
            passwordMismatch: 'Las contraseñas no coinciden.',
            changePasswordTitle: 'Cambiar la contraseña',
            currentPassword: 'Contraseña actual',
            newPassword: 'Nueva contraseña',
            confirmPassword: 'Confirmar la nueva contraseña',
            changePasswordSubmit: 'Actualizar la contraseña',
            changePasswordSaved: 'Contraseña actualizada.',
            displayName: 'Nombre mostrado',
            displayNameHint: 'Visible en partida (diario, banner…)',
            displayNamePlaceholder: 'Tu nombre',
            avatar: 'Avatar',
            avatarOption: 'Avatar {n}',
            saveProfile: 'Guardar los cambios',
            profileSaved: 'Perfil guardado.',
            profileSaveFailed: 'No se pudo guardar el perfil.',
            profileUnsavedHint: 'Cambios sin guardar.',
            contacts: 'Contactos',
            contactsHint: 'Gestionar la lista de contactos',
            contactsPanel: {
                title: 'Contactos',
                back: 'Volver',
                addLabel: 'Añadir por correo',
                addPlaceholder: 'amigo@ejemplo.com',
                addSubmit: 'Enviar solicitud',
                empty: 'Ningún contacto por ahora.',
                acceptedTitle: 'Contactos',
                incomingTitle: 'Solicitudes recibidas',
                outgoingTitle: 'Solicitudes enviadas',
                accept: 'Aceptar',
                decline: 'Rechazar',
                cancelRequest: 'Cancelar',
                remove: 'Quitar',
                unnamed: 'Jugador',
                inviteReceived: '{name} quiere añadirte como contacto.',
                inviteAccepted: '{name} ha aceptado tu invitación.',
                manageListLink: 'Gestionar mi lista de contactos',
                dismissAria: 'Cerrar',
                errors: {
                    INVALID_EMAIL: 'Correo electrónico no válido.',
                    NOT_FOUND: 'Ninguna cuenta con este correo.',
                    SELF: 'No puedes añadirte a ti mismo.',
                    ALREADY_FRIENDS: 'Ya está en tus contactos.',
                    ALREADY_PENDING: 'Solicitud ya enviada.',
                    ALREADY_PENDING_THEM:
                        'Esta persona ya te envió una solicitud.',
                    UNKNOWN: 'Se ha producido un error.',
                },
            },
            decks: 'Mis mazos',
            decksHint: 'Gestionar la lista de mazos',
            soon: 'pronto',
            errors: {
                INVALID_EMAIL: 'Correo electrónico no válido.',
                WEAK_PASSWORD:
                    'Contraseña insuficiente: mínimo 8 caracteres, con al menos una letra, un dígito y un carácter especial (!?@#…).',
                EMAIL_TAKEN: 'Ya existe una cuenta con este correo.',
                INVALID_CREDENTIALS: 'Correo o contraseña incorrectos.',
                EMAIL_NOT_VERIFIED:
                    'Confirma primero el código recibido por correo.',
                INVALID_CODE: 'Código incorrecto.',
                CODE_EXPIRED:
                    'Código caducado — solicita otro o inténtalo de nuevo.',
                RATE_LIMITED:
                    'Espera un minuto antes de pedir otro código.',
                PENDING_NOT_FOUND:
                    'No hay un registro en curso para este correo.',
                MAIL_NOT_CONFIGURED:
                    'El envío de correo no está configurado en el servidor.',
                MAIL_SEND_FAILED:
                    'No se pudo enviar el correo. Inténtalo más tarde.',
                WRONG_PASSWORD: 'La contraseña actual es incorrecta.',
                NO_PASSWORD:
                    'Esta cuenta no tiene contraseña (inicio con Google).',
                GOOGLE_AUTH_FAILED: 'No se pudo iniciar sesión con Google.',
                NETWORK: 'Servidor inalcanzable. Inténtalo de nuevo.',
                API_UNAVAILABLE:
                    'El servicio de cuenta no responde (configuración del servidor). Inténtalo más tarde.',
                UNKNOWN:
                    'No se pudo completar — revisa los datos o inténtalo de nuevo.',
            },
        },
        quit: 'Volver al inicio',
        quitPrompt: '¿Dejar la partida y volver al inicio?',
        cancel: 'Cancelar',
        confirm: 'Confirmar',
    },
    dock: {
        hand: 'Tu mano',
        sites: 'Sitios',
        options: 'Opciones',
    },
    welcome: {
        menuAria: 'Menú principal',
        collection: 'Mi colección',
        play: 'Lanzar una partida',
        login: 'Iniciar sesión',
        register: 'Crear una cuenta',
        welcomeBack: 'Bienvenido, {name}.',
        activeDeck: 'Mazo activo: {name}',
        noActiveDeck: 'Ningún mazo activo',
        create: 'Crear una partida',
        join: 'Unirse a una partida',
        playWithDeck: 'Jugar con tu mazo activo',
        playWithPrecon: 'Jugar con un mazo preconstruido',
        selectPreconDeck: 'Seleccionar un mazo preconstruido',
        preconDeck: 'Mazo: {name}',
        noPreconDeck: 'Ningún mazo preconstruido seleccionado',
        needPreconDeck:
            'Selecciona un mazo preconstruido antes de jugar.',
        playVsBot: 'Jugar contra un BOT',
        botOpponentLabel: 'Mazo usado por el BOT:',
        chooseBotDeck: 'Elegir un mazo',
        launchBotMatch: 'Lanzar la partida contra el BOT',
        tutorial: 'Tutorial',
        soon: 'Pronto',
        myDecks: 'Mis mazos',
        noDecksHint:
            'Ningún mazo en esta cuenta — abre Mis mazos para añadir uno o importar un código.',
        needActiveDeck:
            'Elige un mazo activo en Mis mazos antes de jugar.',
        needAccountForCustomDeck:
            'Crea una cuenta o inicia sesión para jugar con un mazo personalizado.',
        needBotDeck: 'Elige un mazo para el BOT.',
        yourDeckLabel: 'Tu mazo:',
        devTools: 'Herramientas DEV',
        devDeckBuilder: 'Abrir el creador de mazos',
        devBotMatch: 'Iniciar una partida BOT local',
        devArtifactPreset: 'Preset: capas de artefactos',
        devCard1C20Preset: 'Preset: 1C20 render',
    },
    match: {
        connecting: 'Conectando a la partida…',
        seatTaken: 'Este asiento ya está ocupado.',
        matchFull: 'Esta partida está completa.',
        notFound: 'Partida no encontrada.',
        joinFailed: 'No se pudo unir a la partida.',
        backHome: 'Volver al inicio',
        creating: 'Creando la partida…',
        joining: 'Entrando…',
        codeLabel: 'Código de partida',
        codeHint: 'Código a transmitir',
        copyCode: 'Copiar código',
        copied: 'Copiado',
        copyForContact: 'Copiar para un contacto',
        copyForContactHint:
            'Prepara un mensaje con el código para pegarlo en otro sitio.',
        copyMessageTemplate:
            '¡Hola {name}! Aquí tienes el código para unirte a mi partida de LOTR TCG: {code}',
        copiedFor: 'Mensaje copiado para {name}',
        noContactsYet:
            'Ningún contacto por ahora — añade algunos en Opciones → Cuenta.',
        enterMatch: 'Entrar en la partida',
        waitingOpponent: 'Esperando al adversario…',
        opponentJoined: 'Adversario conectado — entrando…',
        cancelHostPrompt:
            'Si sales, se anulará la partida: el código ya no servirá. ¿Continuar?',
        cannotJoinOwn: 'Ya eres el anfitrión de esta partida.',
        joinCodeLabel: 'Código de la partida',
        joinCodePlaceholder: 'Pega el código recibido',
        joinSubmit: 'Unirse a la partida',
        invalidCode: 'Código no válido.',
        deckLabel: 'Tu mazo',
        cancel: 'Volver',
    },
    contactsChat: {
        fabAria: 'Lista de contactos',
        onlineCountAria: '{n} contactos en línea',
        unreadBadgeAria: '{n} mensajes no leídos',
        listTitle: 'Contactos',
        listEmpty: 'Ningún contacto por ahora.',
        online: 'En línea',
        offline: 'Desconectado',
        openChatAria: 'Chatear con {name}',
        chatWith: 'Chat con {name}',
        placeholder: 'Tu mensaje…',
        send: 'Enviar',
        closeChat: 'Cerrar chat',
        closeList: 'Cerrar lista',
    },
};

function withChrome(
    lang: SupportedLanguage,
    base: Omit<UiMessages, 'chrome' | 'targeting' | 'deckBuilder'>
): UiMessages {
    return {
        ...base,
        chrome: CHROME_MESSAGES[lang],
        targeting: TARGETING_MESSAGES[lang],
        deckBuilder: DECK_BUILDER_MESSAGES[lang],
    };
}

export const UI_MESSAGES: Record<SupportedLanguage, UiMessages> = {
    fr: withChrome('fr', fr),
    en: withChrome('en', en),
    de: withChrome('de', de),
    it: withChrome('it', it),
    es: withChrome('es', es),
};
