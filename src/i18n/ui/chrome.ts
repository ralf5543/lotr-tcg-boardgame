import type { SupportedLanguage } from '../languages';

/** Chrome plateau : phases, bandeau, toaster, rail, overlays. */
export type ChromeMessages = {
    phases: {
        setup: string;
        fellowship: string;
        shadow: string;
        maneuver: string;
        archery: string;
        assignment: string;
        skirmish: string;
        regroup: string;
        /** Libellés courts bandeau (Compagnie, Ombre…). */
        short: {
            setup: string;
            fellowship: string;
            shadow: string;
            maneuver: string;
            archery: string;
            assignment: string;
            skirmish: string;
            regroup: string;
        };
    };
    banner: {
        phase: string;
        activePlayer: string;
        endFellowship: string;
        endShadow: string;
        validateShadowHand: string;
        moveToSite: string;
        endTurn: string;
        validateHandEndTurn: string;
    };
    common: {
        pass: string;
        cancel: string;
        confirm: string;
        activateEffect: string;
        close: string;
        you: string;
        freePeoples: string;
        shadow: string;
        waitingFor: (name: string) => string;
        escapeToCancel: string;
        /** Libellé de la réserve (rail). */
        twilightPool: string;
        /** Mot « crépuscule / twilight… » (singulier). */
        twilight: string;
        /** Pluriel si la langue en a un distinct. */
        twilights: string;
        /** Alt carte face cachée. */
        faceDownCard: string;
        /** Alt jeton fardeau. */
        burdenToken: string;
    };
    toast: {
        actionRequired: string;
        lobby: string;
        lobbyWaiting: string;
        lobbyReadyWaiting: (name: string) => string;
        /** Antichambre : camps pas encore choisis. */
        lobbyCampsHint: string;
        lobbyConfirmDeck: string;
        lobbySelectDeck: string;
        lobbyDeckInvalid: (detail: string) => string;
        /** Invité : deck illégal dans le format de table. `{format}` = libellé EN. */
        lobbyFormatMismatch: (format: string) => string;
        burdenBid: string;
        burdenBidBody: string;
        chooseFirst: string;
        chooseFirstWin: string;
        chooseFirstWait: string;
        /** Adversaire nomme qui prend les Peuples Libres. */
        chooseFirstWaitNamed: (name: string) => string;
        mulligan: string;
        mulliganBody: string;
        mulliganWait: string;
        muster: string;
        /** Consignes muster (Rassembleur). */
        musterBody: (n: number) => string;
        forcedChoice: string;
        /** Choix entre coûts « To play » alternatifs. */
        toPlayCost: string;
        chooseOption: string;
        exert: string;
        discard: string;
        siteEffect: string;
        siteEffectLeft: string;
        siteEffectOptional: string;
        siteFollowerExert: string;
        startOfPhase: string;
        response: string;
        startOfSkirmish: string;
        eachTime: string;
        whenYouPlay: string;
        optionalEffect: string;
        reveal: string;
        threats: string;
        siteWounds: string;
        yourTurnToRespond: string;
        yourTurnToAct: string;
        respondOrPass: string;
        /** Fenêtre d’action : phase courte (Compagnie, Ombre…). */
        actOrPass: (phaseLabel: string) => string;
        siteChoice: string;
        siteChoiceN: (n: number) => string;
        shadowRefill: string;
        fpRefill: string;
        assignment: string;
        stack: string;
        replaceSite: string;
        playOnSite: string;
        stackOnSite: string;
        playFromStack: string;
        sanctuary: string;
        chooseTarget: string;
        pendingCard: string;
        playFirstFp: string;
        playSecondShadow: string;
        keepHand: string;
        mulliganDraw: string;
        validateDrawn: (n: number) => string;
        ignoreMuster: string;
        endStartOfPhase: string;
        validate: string;
        proceedToSkirmishes: string;
        validateWithoutDiscard: string;
        validateReveal: string;
        preventTwilight: (n: number) => string;
        preventBurdens: (n: number) => string;
        preventDiscardUnbound: string;
        preventExertCompanion: string;
        preventWoundBearer: string;
        passPlayNothing: string;
        leaveShadowAssign: string;
        assignRemaining: string;
        discardPossessionOrCondition: string;
        exertAMan: string;
        fpChooseDiscard: string;
        fpChooseExertMan: string;
        shadowChooseCondition: string;
        discardConditionInPlay: string;
        gameInProgress: string;
        deadPileRemoveYou: string;
        deadPileRemoveWait: string;
        preventAssignWait: string;
        preventExhaustWait: string;
        preventThreatsWait: string;
        preventCancelSkirmishWait: (name: string) => string;
        revealHandMayDiscard: string;
        revealHandView: string;
        revealDeckTop: string;
        revealOwnDeckTop: string;
        revealOrderBottom: string;
        revealChooseBonus: string;
        revealHandWait: (name: string) => string;
        revealCardsWait: (name: string) => string;
        revealWaitOtherConfirm: (name: string) => string;
        threatWoundsAssign: (n: number) => string;
        threatWoundsWait: string;
        siteWoundsAssign: (n: number) => string;
        siteWoundsWait: (name: string) => string;
        placeSite1Body: string;
        placeNextSiteBody: string;
        shadowRefillBody: string;
        fpRefillBody: string;
        yieldAssignmentAsk: string;
        shadowAssignYou: string;
        shadowAssignWait: string;
        chooseTargetBody: string;
        chooseExertCompanion: string;
        siteDecideWait: (name: string) => string;
        optionalEffectHint: string;
        escapeCancelHint: string;
        sitePhaseMode: {
            designateCompanions: (n: number) => string;
            designateTarget: (n: number, target: string) => string;
            discardFromHand: (n: number) => string;
            removeBurdens: (n: number) => string;
            playNazgul: string;
            playMinion: string;
            playTarget: (target: string) => string;
            draw: (n: number) => string;
            discardCondition: string;
        };
    };
    bidding: {
        placeBid: (pointsLabel: string) => string;
    };
    pointsFardeau: (n: number) => string;
    rail: {
        drawDeck: string;
        drawDeckTitle: string;
        discard: string;
        cemetery: string;
        removed: (n: number) => string;
        threatOne: string;
        threats: (n: number) => string;
        threatLimit: (n: number) => string;
        advPrefix: string;
        empty: string;
        cardsCount: (n: number) => string;
        initiative: string;
        initiativeTitle: string;
        journal: string;
        chat: string;
        filterFeed: string;
        chatMessages: string;
        gameJournal: string;
        noChat: string;
        writePlaceholder: string;
        chatUnavailable: string;
        chatMessageAria: string;
        send: string;
        playerFallback: (id: string) => string;
        /** Affiché une fois dans le fil quand le plafond journal est atteint. */
        journalCapReached: (n: number) => string;
    };
    overlay: {
        emptyPile: string;
        noCards: string;
        cardsOrder: (n: number) => string;
        cardsPick: (n: number) => string;
        copies: (n: number) => string;
        myDiscard: string;
        myCemetery: string;
        opponentDiscard: string;
        opponentCemetery: string;
        myRemoved: string;
        opponentRemoved: string;
        deckOrDiscard: string;
        deck: string;
        yourDiscard: string;
        revealedCards: string;
        opponentHandRevealed: string;
    };
    dormantFellowship: {
        banner: (n: number) => string;
        collapse: string;
        expand: string;
        empty: string;
    };
    /** Infobulle badge errance (+2 crépuscule). */
    roamingPenalty: string;
    gameEnd: {
        youWin: string;
        namedWins: (name: string) => string;
        newGame: string;
        watchBoard: string;
        siteNine: (name: string, female: boolean) => string;
        corruption: (name: string, female: boolean) => string;
        ringBearerKilled: (name: string) => string;
    };
};

const fr: ChromeMessages = {
    phases: {
        setup: 'Mise en place',
        fellowship: 'Phase de compagnie',
        shadow: "Phase de l'Ombre",
        maneuver: 'Phase de manœuvre',
        archery: "Phase d'archerie",
        assignment: "Phase d'affectation",
        skirmish: 'Phase de combat',
        regroup: 'Phase de ralliement',
        short: {
            setup: 'Mise en place',
            fellowship: 'Compagnie',
            shadow: 'Ombre',
            maneuver: 'Manœuvre',
            archery: 'Archerie',
            assignment: 'Affectation',
            skirmish: 'Combat',
            regroup: 'Ralliement',
        },
    },
    banner: {
        phase: 'Phase :',
        activePlayer: 'Joueur actif :',
        endFellowship: 'Terminer la Phase de Compagnie',
        endShadow: "Terminer la Phase de l'Ombre",
        validateShadowHand: 'Valider la main (Ombre)',
        moveToSite: "Avancer jusqu'au prochain site",
        endTurn: 'Terminer votre tour',
        validateHandEndTurn: 'Valider votre main et mettre fin à votre tour',
    },
    common: {
        pass: 'Passer',
        cancel: 'Annuler',
        confirm: 'Valider',
        activateEffect: 'Activer l’effet',
        close: 'Fermer',
        you: 'Vous',
        freePeoples: 'Peuples Libres',
        shadow: 'Ombre',
        waitingFor: (name) => `En attente de ${name}…`,
        escapeToCancel: ' Échap pour annuler.',
        twilightPool: 'Réserve crépusculaire',
        twilight: 'crépuscule',
        twilights: 'crépuscules',
        faceDownCard: 'Carte masquée',
        burdenToken: 'Fardeau',
    },
    toast: {
        actionRequired: 'ACTION REQUISE',
        lobby: 'ANTICHAMBRE',
        lobbyWaiting:
            'Votre deck n’est pas encore chargé sur la table. Confirmez-le pour continuer.',
        lobbyReadyWaiting: (name) =>
            `Deck prêt. En attente de ${name}…`,
        lobbyCampsHint:
            'Les camps (Peuples libres / Ombre) seront choisis après l’enchère de fardeaux.',
        lobbyConfirmDeck: 'Confirmer mon deck',
        lobbySelectDeck: 'Sélectionner votre deck',
        lobbyDeckInvalid: (detail) => `Deck refusé : ${detail}`,
        lobbyFormatMismatch: (format) =>
            `Votre deck actuel n’est pas légal en ${format}. Choisissez un autre deck pour jouer cette partie.`,
        burdenBid: 'ENCHÈRE DE FARDEAUX',
        burdenBidBody:
            'Misez des points-fardeau pour déterminer qui choisira le premier joueur.',
        chooseFirst: 'CHOIX DU PREMIER JOUEUR',
        chooseFirstWin: 'Vous avez gagné l’enchère ! Choisissez votre camp.',
        chooseFirstWait: 'En attente du choix du premier joueur…',
        chooseFirstWaitNamed: (name) =>
            `${name} choisit qui prend les Peuples Libres…`,
        mulligan: 'PHASE DE MULLIGAN',
        mulliganBody:
            'Examinez votre main de 8 cartes. Voulez-vous la garder ou faire un Mulligan ?',
        mulliganWait: 'En attente de la décision Mulligan…',
        muster: 'RASSEMBLEUR',
        musterBody: (n) =>
            `Vous avez ${n} carte${n > 1 ? 's' : ''} avec Rassembleur. Vous pouvez défausser jusqu'à ${n} carte${n > 1 ? 's' : ''} pour en piocher autant.`,
        forcedChoice: 'CHOIX FORCÉ',
        toPlayCost: 'COÛT POUR JOUER',
        chooseOption: 'Choisissez une option.',
        exert: 'AFFAIBLIR',
        discard: 'DÉFAUSSE',
        siteEffect: 'EFFET DU SITE',
        siteEffectLeft: 'EFFET DU SITE QUITTÉ',
        siteEffectOptional:
            'Vous pouvez utiliser l’effet optionnel de ce site.',
        siteFollowerExert:
            'Vous pouvez affaiblir un compagnon après le transfert.',
        startOfPhase: 'DÉBUT DE PHASE',
        response: 'RÉPONSE',
        startOfSkirmish: 'DÉBUT DU COMBAT',
        eachTime: 'CHAQUE FOIS',
        whenYouPlay: 'QUAND VOUS JOUEZ',
        optionalEffect: 'EFFET OPTIONNEL',
        reveal: 'RÉVÉLATION',
        threats: 'MENACES',
        siteWounds: 'BLESSURES DU SITE',
        yourTurnToRespond: 'À VOTRE TOUR DE RÉAGIR',
        yourTurnToAct: 'TOUR D’ACTION',
        respondOrPass: 'À votre tour de répondre ou de passer.',
        actOrPass: (phaseLabel) => {
            const p = phaseLabel.trim() || 'phase';
            const de = /^[aeiouyàâäæéèêëïîôöœùûü]/i.test(p)
                ? `d’${p}`
                : `de ${p}`;
            return `Jouer des actions/cartes ${de}, ou passez.`;
        },
        siteChoice: 'CHOIX DU SITE',
        siteChoiceN: (n) => `CHOIX DU SITE ${n}`,
        shadowRefill: 'RECONSTITUTION DE L’OMBRE',
        fpRefill: 'RECONSTITUTION DES PEUPLES LIBRES',
        assignment: 'AFFECTATION',
        stack: 'EMPILER',
        replaceSite: 'REMPLACER UN SITE',
        playOnSite: 'JOUER SUR UN SITE',
        stackOnSite: 'EMPILER SUR UN SITE',
        playFromStack: 'JOUER DEPUIS LA PILE',
        sanctuary: 'SANCTUAIRE',
        chooseTarget: 'CHOIX DE CIBLE',
        pendingCard: 'CARTE EN COURS',
        playFirstFp: 'Jouer Premier (Peuples Libres)',
        playSecondShadow: 'Jouer Second (Ombre)',
        keepHand: 'Garder ma main',
        mulliganDraw: 'Mulligan (8 nouvelles)',
        validateDrawn: (n) =>
            `Valider (${n} piochée${n > 1 ? 's' : ''})`,
        ignoreMuster: 'Ignorer « Rassembleur »',
        endStartOfPhase: 'Terminer le début de phase',
        validate: 'Valider',
        proceedToSkirmishes: 'Passer aux combats',
        validateWithoutDiscard: 'Valider sans défausser',
        validateReveal: 'Valider la révélation',
        preventTwilight: (n) =>
            `Empêcher (−${n} ${n > 1 ? 'crépuscules' : 'crépuscule'})`,
        preventBurdens: (n) =>
            `Empêcher (+${n} fardeau${n > 1 ? 'x' : ''})`,
        preventDiscardUnbound:
            'Empêcher (défausser un compagnon dissocié)',
        preventExertCompanion: 'Empêcher (affaiblir ce compagnon)',
        preventWoundBearer: 'Empêcher (blesser le Porteur)',
        passPlayNothing: 'PASSER',
        leaveShadowAssign: 'Laissez l’Ombre affecter ses séides…',
        assignRemaining: 'Affectez vos séides restants, ou validez.',
        discardPossessionOrCondition:
            'Défaussez une possession ou une situation.',
        exertAMan: 'Affaiblissez un Homme.',
        fpChooseDiscard:
            'Les Peuples Libres choisissent une possession ou une situation à défausser…',
        fpChooseExertMan:
            'Les Peuples Libres choisissent un Homme à affaiblir…',
        shadowChooseCondition: 'L’Ombre choisit une situation à défausser…',
        discardConditionInPlay: 'Défaussez une situation en jeu.',
        gameInProgress: 'Partie en cours',
        deadPileRemoveYou: 'Placez une carte de votre pile de mort hors jeu.',
        deadPileRemoveWait:
            'Les Peuples Libres placent une carte de leur pile de mort hors jeu…',
        preventAssignWait:
            'Les Peuples Libres décident s’ils empêchent l’affectation…',
        preventExhaustWait:
            'Les Peuples Libres décident s’ils empêchent l’épuisement…',
        preventThreatsWait:
            'Les Peuples Libres décident s’ils empêchent les menaces…',
        preventCancelSkirmishWait: (name) =>
            `${name} peut empêcher l’annulation du combat…`,
        revealHandMayDiscard:
            'Cartes révélées. Cliquez-en une pour la défausser, ou validez sans défausser.',
        revealHandView: 'Main révélée. Consultez les cartes puis validez.',
        revealDeckTop:
            'Cartes révélées du dessus de la pioche adverse. Validez pour appliquer les effets.',
        revealOwnDeckTop:
            'Cartes révélées du dessus de votre pioche. Validez pour continuer.',
        revealOrderBottom:
            'Cliquez les cartes dans l’ordre où elles iront sous votre pioche.',
        revealChooseBonus: 'Désignez un Elfe pour le bonus de force.',
        revealHandWait: (name) => `${name} consulte votre main…`,
        revealCardsWait: (name) => `${name} consulte les cartes révélées…`,
        revealWaitOtherConfirm: (name) =>
            `${name} doit encore valider les cartes révélées.`,
        threatWoundsAssign: (n) =>
            `Un compagnon ou un allié est mort. Assignez ${n} blessure(s) à vos compagnons.`,
        threatWoundsWait:
            'Les Peuples Libres assignent les blessures des menaces…',
        siteWoundsAssign: (n) =>
            `Assignez ${n} blessure(s) à vos personnages.`,
        siteWoundsWait: (name) => `${name} assigne les blessures du site…`,
        placeSite1Body:
            'Choisissez et posez votre premier site depuis votre deck de sites.',
        placeNextSiteBody:
            'Choisissez et posez le prochain site sur la case inexplorée.',
        shadowRefillBody:
            'Cliquez sur les cartes de votre main pour les défausser si nécessaire, puis validez.',
        fpRefillBody:
            'Cliquez sur les cartes de votre main pour ajuster à 8 cartes maximum et terminer le tour.',
        yieldAssignmentAsk:
            'Laissez l’Ombre affecter tous les autres séides non-affectés ?',
        shadowAssignYou:
            'Affectez vos séides restants, ou passez directement aux combats.',
        shadowAssignWait: 'L’Ombre affecte les séides restants…',
        chooseTargetBody: 'Choisissez une cible.',
        chooseExertCompanion: 'Choisissez un compagnon à affaiblir.',
        siteDecideWait: (name) => `${name} décide d’utiliser l’effet du site…`,
        optionalEffectHint:
            'Vous pouvez activer l’effet optionnel de cette carte.',
        escapeCancelHint: ' Échap pour annuler.',
        sitePhaseMode: {
            designateCompanions: (n) => `Désignez ${n} compagnon(s)`,
            designateTarget: (n, target) => `Désignez ${n} ${target}`,
            discardFromHand: (n) => `défausser ${n} carte(s)`,
            removeBurdens: (n) => `retirer ${n} fardeau(x)`,
            playNazgul: 'jouer un Nazgûl',
            playMinion: 'jouer un séide',
            playTarget: (target) => `jouer ${target}`,
            draw: (n) => `piocher ${n} carte(s)`,
            discardCondition: 'défausser une situation',
        },
    },
    bidding: {
        placeBid: (points) => `Miser ${points}`,
    },
    pointsFardeau: (n) =>
        n <= 1 ? `${n} point-fardeau` : `${n} points-fardeau`,
    rail: {
        drawDeck: 'Pioche',
        drawDeckTitle: 'Pioche — face cachée, non consultable',
        discard: 'Défausse',
        cemetery: 'Cimetière',
        removed: (n) => `Retirées du jeu · ${n}`,
        threatOne: '1 menace',
        threats: (n) => `${n} menaces`,
        threatLimit: (n) => `limite ${n} compagnons`,
        advPrefix: 'Adv. ',
        empty: 'vide',
        cardsCount: (n) => `${n} cartes`,
        initiative: 'Initiative',
        initiativeTitle:
            'Le joueur Peuples Libres a l’initiative s’il a au moins 4 cartes en main ; sinon l’Ombre l’a.',
        journal: 'Journal',
        chat: 'Chat',
        filterFeed: 'Filtrer le journal',
        chatMessages: 'Messages de chat',
        gameJournal: 'Journal de la partie',
        noChat: 'Aucun message de chat',
        writePlaceholder: 'Écrire…',
        chatUnavailable: 'Chat indisponible',
        chatMessageAria: 'Message de chat',
        send: 'Envoyer',
        playerFallback: (id) => `Joueur ${id}`,
        journalCapReached: (n) =>
            `Limite de mémoire du journal atteinte (${n} lignes). Les entrées les plus anciennes ont été retirées.`,
    },
    overlay: {
        emptyPile: 'Cette pile est vide.',
        noCards: 'Aucune carte',
        cardsOrder: (n) =>
            n === 1
                ? '1 carte · ordre : dernière en haut de pile en premier'
                : `${n} cartes · ordre : dernière en haut de pile en premier`,
        cardsPick: (n) =>
            `${n} carte${n > 1 ? 's' : ''} · choisissez une carte jouable`,
        copies: (n) => `${n} exemplaires`,
        myDiscard: 'Ma défausse',
        myCemetery: 'Mon cimetière',
        opponentDiscard: 'Défausse adverse',
        opponentCemetery: 'Cimetière adverse',
        myRemoved: 'Mes cartes retirées du jeu',
        opponentRemoved: 'Cartes adverses retirées du jeu',
        deckOrDiscard: 'Pioche ou défausse',
        deck: 'Pioche',
        yourDiscard: 'Votre défausse',
        revealedCards: 'Cartes révélées',
        opponentHandRevealed: 'Main adverse révélée',
    },
    dormantFellowship: {
        banner: (n) =>
            `🛡️ Compagnie en sommeil (${n} compagnon${n > 1 ? 's' : ''})`,
        collapse: 'Cliquez pour réduire 🔼',
        expand: 'Cliquez pour inspecter 🔽',
        empty: 'Aucun compagnon.',
    },
    roamingPenalty: 'Pénalité d’errance (+2 Crépuscule)',
    gameEnd: {
        youWin: 'Vous remportez la partie',
        namedWins: (name) => `${name} remporte la partie`,
        newGame: 'Nouvelle partie',
        watchBoard: 'Regarder le plateau',
        siteNine: (name, female) =>
            female
                ? `${name}, aidée de ses compagnons, a détruit l’Anneau de Sauron.`
                : `${name}, aidé de ses compagnons, a détruit l’Anneau de Sauron.`,
        corruption: (name, female) =>
            female
                ? `${name} a été corrompue par la volonté de l’Anneau.`
                : `${name} a été corrompu par la volonté de l’Anneau.`,
        ringBearerKilled: (name) =>
            `${name} a succombé à ses blessures.`,
    },
};

const en: ChromeMessages = {
    phases: {
        setup: 'Setup',
        fellowship: 'Fellowship phase',
        shadow: 'Shadow phase',
        maneuver: 'Maneuver phase',
        archery: 'Archery phase',
        assignment: 'Assignment phase',
        skirmish: 'Skirmish phase',
        regroup: 'Regroup phase',
        short: {
            setup: 'Setup',
            fellowship: 'Fellowship',
            shadow: 'Shadow',
            maneuver: 'Maneuver',
            archery: 'Archery',
            assignment: 'Assignment',
            skirmish: 'Skirmish',
            regroup: 'Regroup',
        },
    },
    banner: {
        phase: 'Phase:',
        activePlayer: 'Active player:',
        endFellowship: 'End the Fellowship Phase',
        endShadow: 'End the Shadow Phase',
        validateShadowHand: 'Confirm hand (Shadow)',
        moveToSite: 'Move to the next site',
        endTurn: 'End your turn',
        validateHandEndTurn: 'Confirm your hand and end your turn',
    },
    common: {
        pass: 'Pass',
        cancel: 'Cancel',
        confirm: 'Confirm',
        activateEffect: 'Activate effect',
        close: 'Close',
        you: 'You',
        freePeoples: 'Free Peoples',
        shadow: 'Shadow',
        waitingFor: (name) => `Waiting for ${name}…`,
        escapeToCancel: ' Escape to cancel.',
        twilightPool: 'Twilight pool',
        twilight: 'twilight',
        twilights: 'twilight',
        faceDownCard: 'Facedown card',
        burdenToken: 'Burden',
    },
    toast: {
        actionRequired: 'ACTION REQUIRED',
        lobby: 'LOBBY',
        lobbyWaiting:
            'Your deck is not on the table yet. Confirm it to continue.',
        lobbyReadyWaiting: (name) => `Deck ready. Waiting for ${name}…`,
        lobbyCampsHint:
            'Sides (Free Peoples / Shadow) are chosen after the burden bid.',
        lobbyConfirmDeck: 'Confirm my deck',
        lobbySelectDeck: 'Select your deck',
        lobbyDeckInvalid: (detail) => `Deck rejected: ${detail}`,
        lobbyFormatMismatch: (format) =>
            `Your current deck is not legal in ${format}. Choose another deck to play this match.`,
        burdenBid: 'BURDEN BID',
        burdenBidBody:
            'Bid burdens to decide who chooses the first player.',
        chooseFirst: 'CHOOSE FIRST PLAYER',
        chooseFirstWin: 'You won the bid! Choose your side.',
        chooseFirstWait: 'Waiting for first player choice…',
        chooseFirstWaitNamed: (name) =>
            `${name} is choosing who takes the Free Peoples…`,
        mulligan: 'MULLIGAN',
        mulliganBody:
            'Look at your hand of 8 cards. Keep it or take a mulligan?',
        mulliganWait: 'Waiting for mulligan decision…',
        muster: 'MUSTER',
        musterBody: (n) =>
            `You have ${n} Muster card${n > 1 ? 's' : ''}. You may discard up to ${n} card${n > 1 ? 's' : ''} to draw that many.`,
        forcedChoice: 'FORCED CHOICE',
        toPlayCost: 'COST TO PLAY',
        chooseOption: 'Choose an option.',
        exert: 'EXERT',
        discard: 'DISCARD',
        siteEffect: 'SITE EFFECT',
        siteEffectLeft: 'LEFT SITE EFFECT',
        siteEffectOptional: 'You may use this site’s optional effect.',
        siteFollowerExert: 'You may exert a companion after the transfer.',
        startOfPhase: 'START OF PHASE',
        response: 'RESPONSE',
        startOfSkirmish: 'START OF SKIRMISH',
        eachTime: 'EACH TIME',
        whenYouPlay: 'WHEN YOU PLAY',
        optionalEffect: 'OPTIONAL EFFECT',
        reveal: 'REVEAL',
        threats: 'THREATS',
        siteWounds: 'SITE WOUNDS',
        yourTurnToRespond: 'YOUR TURN TO RESPOND',
        yourTurnToAct: 'ACTION TURN',
        respondOrPass: 'Your turn to respond or pass.',
        actOrPass: (phaseLabel) =>
            `Play ${phaseLabel.trim() || 'phase'} actions/cards, or pass.`,
        siteChoice: 'CHOOSE SITE',
        siteChoiceN: (n) => `CHOOSE SITE ${n}`,
        shadowRefill: 'SHADOW HAND REFILL',
        fpRefill: 'FREE PEOPLES HAND REFILL',
        assignment: 'ASSIGNMENT',
        stack: 'STACK',
        replaceSite: 'REPLACE A SITE',
        playOnSite: 'PLAY ON A SITE',
        stackOnSite: 'STACK ON A SITE',
        playFromStack: 'PLAY FROM STACK',
        sanctuary: 'SANCTUARY',
        chooseTarget: 'CHOOSE TARGET',
        pendingCard: 'PENDING CARD',
        playFirstFp: 'Play First (Free Peoples)',
        playSecondShadow: 'Play Second (Shadow)',
        keepHand: 'Keep my hand',
        mulliganDraw: 'Mulligan (8 new cards)',
        validateDrawn: (n) =>
            `Confirm (${n} drawn)`,
        ignoreMuster: 'Ignore Muster',
        endStartOfPhase: 'End start of phase',
        validate: 'Confirm',
        proceedToSkirmishes: 'Proceed to skirmishes',
        validateWithoutDiscard: 'Confirm without discarding',
        validateReveal: 'Confirm reveal',
        preventTwilight: (n) => `Prevent (−${n} twilight)`,
        preventBurdens: (n) =>
            `Prevent (+${n} burden${n > 1 ? 's' : ''})`,
        preventDiscardUnbound: 'Prevent (discard an unbound companion)',
        preventExertCompanion: 'Prevent (exert this companion)',
        preventWoundBearer: 'Prevent (wound the Ring-bearer)',
        passPlayNothing: 'PASS',
        leaveShadowAssign: 'Let Shadow assign minions…',
        assignRemaining: 'Assign your remaining minions, or confirm.',
        discardPossessionOrCondition: 'Discard a possession or condition.',
        exertAMan: 'Exert a Man.',
        fpChooseDiscard:
            'Free Peoples choose a possession or condition to discard…',
        fpChooseExertMan: 'Free Peoples choose a Man to exert…',
        shadowChooseCondition: 'Shadow chooses a condition to discard…',
        discardConditionInPlay: 'Discard a condition in play.',
        gameInProgress: 'Game in progress',
        deadPileRemoveYou: 'Place a card from your dead pile out of play.',
        deadPileRemoveWait:
            'Free Peoples are placing a card from their dead pile out of play…',
        preventAssignWait:
            'Free Peoples are deciding whether to prevent the assignment…',
        preventExhaustWait:
            'Free Peoples are deciding whether to prevent the exhaust…',
        preventThreatsWait:
            'Free Peoples are deciding whether to prevent the threats…',
        preventCancelSkirmishWait: (name) =>
            `${name} may prevent the skirmish cancellation…`,
        revealHandMayDiscard:
            'Cards revealed. Click one to discard, or confirm without discarding.',
        revealHandView: 'Hand revealed. Review the cards then confirm.',
        revealDeckTop:
            'Cards revealed from the top of the opponent’s draw deck. Confirm to apply effects.',
        revealOwnDeckTop:
            'Cards revealed from the top of your draw deck. Confirm to continue.',
        revealOrderBottom:
            'Click the cards in the order they will go on the bottom of your draw deck.',
        revealChooseBonus: 'Choose an Elf to receive the strength bonus.',
        revealHandWait: (name) => `${name} is looking at your hand…`,
        revealCardsWait: (name) => `${name} is reviewing the revealed cards…`,
        revealWaitOtherConfirm: (name) =>
            `${name} still needs to confirm the revealed cards.`,
        threatWoundsAssign: (n) =>
            `A companion or ally died. Assign ${n} wound(s) to your companions.`,
        threatWoundsWait: 'Free Peoples are assigning threat wounds…',
        siteWoundsAssign: (n) => `Assign ${n} wound(s) to your characters.`,
        siteWoundsWait: (name) => `${name} is assigning site wounds…`,
        placeSite1Body:
            'Choose and place your first site from your site deck.',
        placeNextSiteBody:
            'Choose and place the next site on the unexplored spot.',
        shadowRefillBody:
            'Click cards in your hand to discard if needed, then confirm.',
        fpRefillBody:
            'Click cards in your hand to adjust to 8 cards max and end the turn.',
        yieldAssignmentAsk:
            'Let Shadow assign all other unassigned minions?',
        shadowAssignYou:
            'Assign your remaining minions, or proceed straight to skirmishes.',
        shadowAssignWait: 'Shadow is assigning remaining minions…',
        chooseTargetBody: 'Choose a target.',
        chooseExertCompanion: 'Choose a companion to exert.',
        siteDecideWait: (name) => `${name} is deciding whether to use the site…`,
        optionalEffectHint: 'You may activate this card’s optional effect.',
        escapeCancelHint: ' Escape to cancel.',
        sitePhaseMode: {
            designateCompanions: (n) => `Spot ${n} companion(s)`,
            designateTarget: (n, target) => `Spot ${n} ${target}`,
            discardFromHand: (n) => `discard ${n} card(s)`,
            removeBurdens: (n) => `remove ${n} burden(s)`,
            playNazgul: 'play a Nazgûl',
            playMinion: 'play a minion',
            playTarget: (target) => `play ${target}`,
            draw: (n) => `draw ${n} card(s)`,
            discardCondition: 'discard a condition',
        },
    },
    bidding: {
        placeBid: (points) => `Bid ${points}`,
    },
    pointsFardeau: (n) => (n === 1 ? `${n} burden` : `${n} burdens`),
    rail: {
        drawDeck: 'Draw deck',
        drawDeckTitle: 'Draw deck — face down, not browsable',
        discard: 'Discard',
        cemetery: 'Dead pile',
        removed: (n) => `Removed from game · ${n}`,
        threatOne: '1 threat',
        threats: (n) => `${n} threats`,
        threatLimit: (n) => `limit ${n} companions`,
        advPrefix: 'Opp. ',
        empty: 'empty',
        cardsCount: (n) => `${n} cards`,
        initiative: 'Initiative',
        initiativeTitle:
            'Free Peoples have initiative with at least 4 cards in hand; otherwise Shadow does.',
        journal: 'Log',
        chat: 'Chat',
        filterFeed: 'Filter log',
        chatMessages: 'Chat messages',
        gameJournal: 'Game log',
        noChat: 'No chat messages',
        writePlaceholder: 'Write…',
        chatUnavailable: 'Chat unavailable',
        chatMessageAria: 'Chat message',
        send: 'Send',
        playerFallback: (id) => `Player ${id}`,
        journalCapReached: (n) =>
            `Journal memory limit reached (${n} lines). The oldest entries have been removed.`,
    },
    overlay: {
        emptyPile: 'This pile is empty.',
        noCards: 'No cards',
        cardsOrder: (n) =>
            n === 1
                ? '1 card · order: top of pile first'
                : `${n} cards · order: top of pile first`,
        cardsPick: (n) =>
            `${n} card${n > 1 ? 's' : ''} · choose a playable card`,
        copies: (n) => `${n} copies`,
        myDiscard: 'My discard',
        myCemetery: 'My dead pile',
        opponentDiscard: 'Opponent discard',
        opponentCemetery: 'Opponent dead pile',
        myRemoved: 'My removed cards',
        opponentRemoved: 'Opponent removed cards',
        deckOrDiscard: 'Draw deck or discard',
        deck: 'Draw deck',
        yourDiscard: 'Your discard',
        revealedCards: 'Revealed cards',
        opponentHandRevealed: 'Opponent hand revealed',
    },
    dormantFellowship: {
        banner: (n) =>
            `🛡️ Fellowship at rest (${n} companion${n > 1 ? 's' : ''})`,
        collapse: 'Click to collapse 🔼',
        expand: 'Click to inspect 🔽',
        empty: 'No companions.',
    },
    roamingPenalty: 'Roaming penalty (+2 Twilight)',
    gameEnd: {
        youWin: 'You win the game',
        namedWins: (name) => `${name} wins the game`,
        newGame: 'New game',
        watchBoard: 'View the board',
        siteNine: (name, female) =>
            female
                ? `${name}, with her companions’ help, destroyed Sauron’s Ring.`
                : `${name}, with his companions’ help, destroyed Sauron’s Ring.`,
        corruption: (name, female) =>
            female
                ? `${name} was corrupted by the will of the Ring.`
                : `${name} was corrupted by the will of the Ring.`,
        ringBearerKilled: (name) => `${name} succumbed to wounds.`,
    },
};

const de: ChromeMessages = {
    phases: {
        setup: 'Vorbereitung',
        fellowship: 'Gemeinschaftsphase',
        shadow: 'Schattenphase',
        maneuver: 'Manöverphase',
        archery: 'Fernkampfphase',
        assignment: 'Zuweisungsphase',
        skirmish: 'Kampfphase',
        regroup: 'Sammelphase',
        short: {
            setup: 'Vorbereitung',
            fellowship: 'Gemeinschaft',
            shadow: 'Schatten',
            maneuver: 'Manöver',
            archery: 'Fernkampf',
            assignment: 'Zuweisung',
            skirmish: 'Kampf',
            regroup: 'Sammeln',
        },
    },
    banner: {
        phase: 'Phase:',
        activePlayer: 'Aktiver Spieler:',
        endFellowship: 'Gemeinschaftsphase beenden',
        endShadow: 'Schattenphase beenden',
        validateShadowHand: 'Hand bestätigen (Schatten)',
        moveToSite: 'Zum nächsten Ort vorrücken',
        endTurn: 'Beende deinen Zug',
        validateHandEndTurn: 'Bestätige deine Hand und beende deinen Zug',
    },
    common: {
        pass: 'Passen',
        cancel: 'Abbrechen',
        confirm: 'Bestätigen',
        activateEffect: 'Effekt aktivieren',
        close: 'Schließen',
        you: 'Du',
        freePeoples: 'Freie Völker',
        shadow: 'Schatten',
        waitingFor: (name) => `Warte auf ${name}…`,
        escapeToCancel: ' Escape zum Abbrechen.',
        twilightPool: 'Zwielichtvorrat',
        twilight: 'Zwielicht',
        twilights: 'Zwielicht',
        faceDownCard: 'Verdeckte Karte',
        burdenToken: 'Lastmarke',
    },
    toast: {
        actionRequired: 'AKTION ERFORDERLICH',
        lobby: 'VORRAUM',
        lobbyWaiting:
            'Dein Deck liegt noch nicht auf dem Tisch. Bestätige es, um weiterzumachen.',
        lobbyReadyWaiting: (name) => `Deck bereit. Warte auf ${name}…`,
        lobbyCampsHint:
            'Die Seiten (Freie Völker / Schatten) werden nach dem Lastmarken-Gebot gewählt.',
        lobbyConfirmDeck: 'Mein Deck bestätigen',
        lobbySelectDeck: 'Deck auswählen',
        lobbyDeckInvalid: (detail) => `Deck abgelehnt: ${detail}`,
        lobbyFormatMismatch: (format) =>
            `Dein aktuelles Deck ist in ${format} nicht legal. Wähle ein anderes Deck, um diese Partie zu spielen.`,
        burdenBid: 'LASTMARKEN-GEBOT',
        burdenBidBody:
            'Bietet Lastmarken, um zu entscheiden, wer den ersten Spieler wählt.',
        chooseFirst: 'ERSTEN SPIELER WÄHLEN',
        chooseFirstWin: 'Du hast das Gebot gewonnen! Wähle deine Seite.',
        chooseFirstWait: 'Warte auf die Wahl des ersten Spielers…',
        chooseFirstWaitNamed: (name) =>
            `${name} wählt, wer die Freien Völker übernimmt…`,
        mulligan: 'MULLIGAN',
        mulliganBody:
            'Sieh dir deine 8 Karten an. Behalten oder Mulligan?',
        mulliganWait: 'Warte auf die Mulligan-Entscheidung…',
        muster: 'APPELL',
        musterBody: (n) =>
            `Du hast ${n} Appell-Karte${n > 1 ? 'n' : ''}. Du darfst bis zu ${n} Karte${n > 1 ? 'n' : ''} ablegen und ebenso viele ziehen.`,
        forcedChoice: 'ERZWUNGENE WAHL',
        toPlayCost: 'KOSTEN ZUM SPIELEN',
        chooseOption: 'Wähle eine Option.',
        exert: 'ERSCHÖPFEN',
        discard: 'ABLEGEN',
        siteEffect: 'ORTSEFFEKT',
        siteEffectLeft: 'VERLASSENER ORT',
        siteEffectOptional: 'Du darfst den optionalen Effekt dieses Orts nutzen.',
        siteFollowerExert:
            'Du darfst nach dem Transfer einen Gefährten erschöpfen.',
        startOfPhase: 'PHASENBEGINN',
        response: 'REAKTION',
        startOfSkirmish: 'KAMPFBEGINN',
        eachTime: 'JEDES MAL',
        whenYouPlay: 'WENN DU SPIELST',
        optionalEffect: 'OPTIONALER EFFEKT',
        reveal: 'AUFDECKEN',
        threats: 'BEDROHUNGEN',
        siteWounds: 'ORTSWUNDEN',
        yourTurnToRespond: 'DU BIST AM ZUG ZU REAGIEREN',
        yourTurnToAct: 'AKTIONSZUG',
        respondOrPass: 'Du kannst reagieren oder passen.',
        actOrPass: (phaseLabel) =>
            `Spiele ${phaseLabel.trim() || 'Phasen'}-Aktionen/Karten, oder passe.`,
        siteChoice: 'ORT WÄHLEN',
        siteChoiceN: (n) => `ORT ${n} WÄHLEN`,
        shadowRefill: 'SCHATTEN-HAND AUFFÜLLEN',
        fpRefill: 'FREIE-VÖLKER-HAND AUFFÜLLEN',
        assignment: 'ZUWEISUNG',
        stack: 'STAPELN',
        replaceSite: 'ORT ERSETZEN',
        playOnSite: 'AUF EINEN ORT SPIELEN',
        stackOnSite: 'AUF EINEN ORT STAPELN',
        playFromStack: 'VOM STAPEL SPIELEN',
        sanctuary: 'ZUFLUCHT',
        chooseTarget: 'ZIEL WÄHLEN',
        pendingCard: 'AUSSTEHENDE KARTE',
        playFirstFp: 'Zuerst spielen (Freie Völker)',
        playSecondShadow: 'Zweitens spielen (Schatten)',
        keepHand: 'Hand behalten',
        mulliganDraw: 'Mulligan (8 neue)',
        validateDrawn: (n) => `Bestätigen (${n} gezogen)`,
        ignoreMuster: 'Appell ignorieren',
        endStartOfPhase: 'Phasenbeginn beenden',
        validate: 'Bestätigen',
        proceedToSkirmishes: 'Zu den Kämpfen',
        validateWithoutDiscard: 'Ohne Ablegen bestätigen',
        validateReveal: 'Aufdecken bestätigen',
        preventTwilight: (n) =>
            `Verhindern (−${n} Einfluss)`,
        preventBurdens: (n) =>
            `Verhindern (+${n} Lastmarke${n > 1 ? 'n' : ''})`,
        preventDiscardUnbound:
            'Verhindern (ungebundenen Gefährten ablegen)',
        preventExertCompanion: 'Verhindern (diesen Gefährten erschöpfen)',
        preventWoundBearer: 'Verhindern (Ringträger verwunden)',
        passPlayNothing: 'PASSEN',
        leaveShadowAssign: 'Lass den Schatten Diener zuweisen…',
        assignRemaining: 'Weise restliche Diener zu oder bestätige.',
        discardPossessionOrCondition: 'Lege einen Besitz oder Zustand ab.',
        exertAMan: 'Spanne einen Menschen an.',
        fpChooseDiscard:
            'Die Freien Völker wählen einen Besitz oder Zustand zum Ablegen…',
        fpChooseExertMan:
            'Die Freien Völker wählen einen Menschen zum Anspannen…',
        shadowChooseCondition: 'Der Schatten wählt einen Zustand zum Ablegen…',
                discardConditionInPlay: 'Lege eine Situation im Spiel ab.',
        gameInProgress: 'Partie läuft',
        deadPileRemoveYou: 'Lege eine Karte aus deinem Friedhof aus dem Spiel.',
        deadPileRemoveWait:
            'Freie Völker legen eine Karte aus ihrem Friedhof aus dem Spiel…',
        preventAssignWait:
            'Freie Völker entscheiden, ob sie die Zuweisung verhindern…',
        preventExhaustWait:
            'Freie Völker entscheiden, ob sie das Erschöpfen verhindern…',
        preventThreatsWait:
            'Freie Völker entscheiden, ob sie die Bedrohungen verhindern…',
        preventCancelSkirmishWait: (name) =>
            `${name} kann die Kampfaufhebung verhindern…`,
        revealHandMayDiscard:
            'Karten aufgedeckt. Klicke eine zum Ablegen oder bestätige ohne Ablegen.',
        revealHandView: 'Hand aufgedeckt. Sieh die Karten an und bestätige.',
        revealDeckTop:
            'Karten vom Nachziehstapel des Gegners aufgedeckt. Bestätige, um Effekte anzuwenden.',
        revealOwnDeckTop:
            'Karten von der Oberseite deines Nachziehstapels aufgedeckt. Bestätige zum Fortfahren.',
        revealOrderBottom:
            'Klicke die Karten in der Reihenfolge, in der sie unter deinen Nachziehstapel kommen.',
        revealChooseBonus: 'Wähle einen Elben für den Stärkebonus.',
        revealHandWait: (name) => `${name} sieht sich deine Hand an…`,
        revealCardsWait: (name) => `${name} sieht sich die aufgedeckten Karten an…`,
        revealWaitOtherConfirm: (name) =>
            `${name} muss die aufgedeckten Karten noch bestätigen.`,
        threatWoundsAssign: (n) =>
            `Ein Gefährte oder Verbündeter ist gestorben. Weise ${n} Wunde(n) zu.`,
        threatWoundsWait: 'Freie Völker weisen Bedrohungswunden zu…',
        siteWoundsAssign: (n) => `Weise ${n} Wunde(n) deinen Charakteren zu.`,
        siteWoundsWait: (name) => `${name} weist Ortswunden zu…`,
        placeSite1Body:
            'Wähle und lege deinen ersten Ort aus deinem Ortdeck.',
        placeNextSiteBody:
            'Wähle und lege den nächsten Ort auf das unerforschte Feld.',
        shadowRefillBody:
            'Klicke Handkarten zum Ablegen falls nötig, dann bestätige.',
        fpRefillBody:
            'Passe deine Hand auf max. 8 an und beende den Zug.',
        yieldAssignmentAsk:
            'Schatten die übrigen nicht zugewiesenen Diener zuweisen lassen?',
        shadowAssignYou:
            'Weise verbleibende Diener zu, oder gehe direkt zu den Kämpfen.',
        shadowAssignWait: 'Schatten weist verbleibende Diener zu…',
        chooseTargetBody: 'Wähle ein Ziel.',
        chooseExertCompanion: 'Wähle einen Gefährten zum Anstrengen.',
        siteDecideWait: (name) => `${name} entscheidet über den Ortseffekt…`,
        optionalEffectHint: 'Du darfst den optionalen Effekt dieser Karte aktivieren.',
        escapeCancelHint: ' Escape zum Abbrechen.',
        sitePhaseMode: {
            designateCompanions: (n) => `Benenne ${n} Gefährte(n)`,
            designateTarget: (n, target) => `Benenne ${n} ${target}`,
            discardFromHand: (n) => `${n} Karte(n) ablegen`,
            removeBurdens: (n) => `${n} Lastmarke(n) entfernen`,
            playNazgul: 'einen Nazgûl spielen',
            playMinion: 'einen Diener spielen',
            playTarget: (target) => `${target} spielen`,
            draw: (n) => `${n} Karte(n) ziehen`,
            discardCondition: 'einen Zustand ablegen',
        },
    },
    bidding: {
        placeBid: (points) => `Bieten ${points}`,
    },
    pointsFardeau: (n) =>
        n === 1 ? `${n} Lastmarke` : `${n} Lastmarken`,
    rail: {
        drawDeck: 'Nachziehstapel',
        drawDeckTitle: 'Nachziehstapel — verdeckt, nicht einsehbar',
        discard: 'Ablagestapel',
        cemetery: 'Totenschrein',
        removed: (n) => `Aus dem Spiel · ${n}`,
        threatOne: '1 Bedrohung',
        threats: (n) => `${n} Bedrohungen`,
        threatLimit: (n) => `Limit ${n} Gefährten`,
        advPrefix: 'Geg. ',
        empty: 'leer',
        cardsCount: (n) => `${n} Karten`,
        initiative: 'Initiative',
        initiativeTitle:
            'Freie Völker haben die Initiative mit mindestens 4 Handkarten; sonst der Schatten.',
        journal: 'Protokoll',
        chat: 'Chat',
        filterFeed: 'Protokoll filtern',
        chatMessages: 'Chatnachrichten',
        gameJournal: 'Spielprotokoll',
        noChat: 'Keine Chatnachrichten',
        writePlaceholder: 'Schreiben…',
        chatUnavailable: 'Chat nicht verfügbar',
        chatMessageAria: 'Chatnachricht',
        send: 'Senden',
        playerFallback: (id) => `Spieler ${id}`,
        journalCapReached: (n) =>
            `Speichergrenze des Protokolls erreicht (${n} Zeilen). Die ältesten Einträge wurden entfernt.`,
    },
    overlay: {
        emptyPile: 'Dieser Stapel ist leer.',
        noCards: 'Keine Karten',
        cardsOrder: (n) =>
            n === 1
                ? '1 Karte · Reihenfolge: oberste zuerst'
                : `${n} Karten · Reihenfolge: oberste zuerst`,
        cardsPick: (n) =>
            `${n} Karte${n > 1 ? 'n' : ''} · wähle eine spielbare Karte`,
        copies: (n) => `${n} Exemplare`,
        myDiscard: 'Mein Ablagestapel',
        myCemetery: 'Mein Totenschrein',
        opponentDiscard: 'Gegnerischer Ablagestapel',
        opponentCemetery: 'Gegnerischer Totenschrein',
        myRemoved: 'Meine entfernten Karten',
        opponentRemoved: 'Gegnerische entfernte Karten',
        deckOrDiscard: 'Nachzieh- oder Ablagestapel',
        deck: 'Nachziehstapel',
        yourDiscard: 'Dein Ablagestapel',
        revealedCards: 'Aufgedeckte Karten',
        opponentHandRevealed: 'Gegnerische Hand aufgedeckt',
    },
    dormantFellowship: {
        banner: (n) =>
            `🛡️ Gemeinschaft ruht (${n} Gefährte${n > 1 ? 'n' : ''})`,
        collapse: 'Klicken zum Einklappen 🔼',
        expand: 'Klicken zum Ansehen 🔽',
        empty: 'Keine Gefährten.',
    },
    roamingPenalty: 'Wanderungsstrafe (+2 Einfluss)',
    gameEnd: {
        youWin: 'Du gewinnst das Spiel',
        namedWins: (name) => `${name} gewinnt das Spiel`,
        newGame: 'Neues Spiel',
        watchBoard: 'Spielfeld ansehen',
        siteNine: (name, female) =>
            female
                ? `${name} hat mit Hilfe ihrer Gefährten Saurons Ring zerstört.`
                : `${name} hat mit Hilfe seiner Gefährten Saurons Ring zerstört.`,
        corruption: (name, female) =>
            female
                ? `${name} wurde vom Willen des Rings verdorben.`
                : `${name} wurde vom Willen des Rings verdorben.`,
        ringBearerKilled: (name) =>
            `${name} erlag den Wunden.`,
    },
};

const it: ChromeMessages = {
    phases: {
        setup: 'Preparazione',
        fellowship: 'Fase della Compagnia',
        shadow: 'Fase dell’Ombra',
        maneuver: 'Fase di Manovra',
        archery: 'Fase degli Arcieri',
        assignment: 'Fase di Assegnazione',
        skirmish: 'Fase di Schermaglia',
        regroup: 'Fase di Raccolta',
        short: {
            setup: 'Preparazione',
            fellowship: 'Compagnia',
            shadow: 'Ombra',
            maneuver: 'Manovra',
            archery: 'Arcieri',
            assignment: 'Assegnazione',
            skirmish: 'Schermaglia',
            regroup: 'Raccolta',
        },
    },
    banner: {
        phase: 'Fase:',
        activePlayer: 'Giocatore attivo:',
        endFellowship: 'Termina la fase di Compagnia',
        endShadow: "Termina la fase dell'Ombra",
        validateShadowHand: 'Conferma mano (Ombra)',
        moveToSite: 'Avanza al prossimo sito',
        endTurn: 'Termina il tuo turno',
        validateHandEndTurn: 'Conferma la tua mano e termina il tuo turno',
    },
    common: {
        pass: 'Passa',
        cancel: 'Annulla',
        confirm: 'Conferma',
        activateEffect: 'Attiva l’effetto',
        close: 'Chiudi',
        you: 'Tu',
        freePeoples: 'Popoli Liberi',
        shadow: 'Ombra',
        waitingFor: (name) => `In attesa di ${name}…`,
        escapeToCancel: ' Esc per annullare.',
        twilightPool: 'Riserva crepuscolare',
        twilight: 'crepuscolo',
        twilights: 'crepuscolo',
        faceDownCard: 'Carta coperta',
        burdenToken: 'Fardello',
    },
    toast: {
        actionRequired: 'AZIONE RICHIESTA',
        lobby: 'ANTICAMERA',
        lobbyWaiting:
            'Il tuo mazzo non è ancora sul tavolo. Confermalo per continuare.',
        lobbyReadyWaiting: (name) => `Mazzo pronto. In attesa di ${name}…`,
        lobbyCampsHint:
            'I campi (Popoli Liberi / Ombra) si scelgono dopo l’asta dei fardelli.',
        lobbyConfirmDeck: 'Conferma il mio mazzo',
        lobbySelectDeck: 'Seleziona il tuo mazzo',
        lobbyDeckInvalid: (detail) => `Mazzo rifiutato: ${detail}`,
        lobbyFormatMismatch: (format) =>
            `Il tuo mazzo attuale non è legale in ${format}. Scegli un altro mazzo per giocare questa partita.`,
        burdenBid: 'ASTA DEI FARDELLI',
        burdenBidBody:
            'Punta fardelli per decidere chi sceglie il primo giocatore.',
        chooseFirst: 'SCELTA DEL PRIMO GIOCATORE',
        chooseFirstWin: 'Hai vinto l’asta! Scegli il tuo schieramento.',
        chooseFirstWait: 'In attesa della scelta del primo giocatore…',
        chooseFirstWaitNamed: (name) =>
            `${name} sceglie chi prende i Popoli Liberi…`,
        mulligan: 'MULLIGAN',
        mulliganBody:
            'Guarda la tua mano di 8 carte. Tenerla o fare mulligan?',
        mulliganWait: 'In attesa della decisione sul mulligan…',
        muster: 'RADUNO',
        musterBody: (n) =>
            `Hai ${n} carta${n > 1 ? 'e' : ''} Raduno. Puoi scartare fino a ${n} carta${n > 1 ? 'e' : ''} per pescarne altrettante.`,
        forcedChoice: 'SCELTA OBBLIGATA',
        toPlayCost: 'COSTO PER GIOCARE',
        chooseOption: 'Scegli un’opzione.',
        exert: 'SFINITE',
        discard: 'SCARTA',
        siteEffect: 'EFFETTO DEL SITO',
        siteEffectLeft: 'EFFETTO DEL SITO LASCIATO',
        siteEffectOptional: 'Puoi usare l’effetto opzionale di questo sito.',
        siteFollowerExert:
            'Puoi sfinire un compagno dopo il trasferimento.',
        startOfPhase: 'INIZIO FASE',
        response: 'RISPOSTA',
        startOfSkirmish: 'INIZIO SCHERMAGLIA',
        eachTime: 'OGNI VOLTA',
        whenYouPlay: 'QUANDO GIOCHI',
        optionalEffect: 'EFFETTO OPZIONALE',
        reveal: 'RIVELAZIONE',
        threats: 'MINACCE',
        siteWounds: 'FERITE DEL SITO',
        yourTurnToRespond: 'TOCCA A TE RISPONDERE',
        yourTurnToAct: 'TURNO DI AZIONE',
        respondOrPass: 'Tocca a te rispondere o passare.',
        actOrPass: (phaseLabel) =>
            `Gioca azioni/carte di ${phaseLabel.trim() || 'fase'}, o passa.`,
        siteChoice: 'SCELTA DEL SITO',
        siteChoiceN: (n) => `SCELTA DEL SITO ${n}`,
        shadowRefill: 'RIFORNIMENTO MANO OMBRA',
        fpRefill: 'RIFORNIMENTO MANO POPOLI LIBERI',
        assignment: 'ASSEGNAZIONE',
        stack: 'IMPILEA',
        replaceSite: 'SOSTITUISCI UN SITO',
        playOnSite: 'GIOCA SU UN SITO',
        stackOnSite: 'IMPILEA SU UN SITO',
        playFromStack: 'GIOCA DALLA PILA',
        sanctuary: 'RIFUGIO',
        chooseTarget: 'SCELTA DEL BERSAGLIO',
        pendingCard: 'CARTA IN CORSO',
        playFirstFp: 'Gioca per primo (Popoli Liberi)',
        playSecondShadow: 'Gioca per secondo (Ombra)',
        keepHand: 'Tieni la mano',
        mulliganDraw: 'Mulligan (8 nuove)',
        validateDrawn: (n) => `Conferma (${n} pescate)`,
        ignoreMuster: 'Ignora Raduno',
        endStartOfPhase: 'Termina inizio fase',
        validate: 'Conferma',
        proceedToSkirmishes: 'Passa alle schermaglie',
        validateWithoutDiscard: 'Conferma senza scartare',
        validateReveal: 'Conferma rivelazione',
        preventTwilight: (n) =>
            `Impedisci (−${n} crepuscolo)`,
        preventBurdens: (n) =>
            `Impedisci (+${n} fardell${n > 1 ? 'i' : 'o'})`,
        preventDiscardUnbound:
            'Impedisci (scarta un compagno non vincolato)',
        preventExertCompanion: 'Impedisci (sfini questo compagno)',
        preventWoundBearer: 'Impedisci (ferisci il Portatore)',
        passPlayNothing: 'PASSA',
        leaveShadowAssign: 'Lascia che l’Ombra assegni i servitori…',
        assignRemaining: 'Assegna i servitori restanti, o conferma.',
        discardPossessionOrCondition: 'Scarta un possesso o una condizione.',
        exertAMan: 'Affatica un Uomo.',
        fpChooseDiscard:
            'I Popoli Liberi scelgono un possesso o una condizione da scartare…',
        fpChooseExertMan: 'I Popoli Liberi scelgono un Uomo da affaticare…',
        shadowChooseCondition: 'L’Ombra sceglie una condizione da scartare…',
                discardConditionInPlay: 'Scarta una situazione in gioco.',
        gameInProgress: 'Partita in corso',
        deadPileRemoveYou: 'Metti fuori gioco una carta dalla pila dei morti.',
        deadPileRemoveWait:
            'I Popoli Liberi mettono fuori gioco una carta dalla pila dei morti…',
        preventAssignWait:
            'I Popoli Liberi decidono se impedire l’assegnazione…',
        preventExhaustWait:
            'I Popoli Liberi decidono se impedire l’esaurimento…',
        preventThreatsWait:
            'I Popoli Liberi decidono se impedire le minacce…',
        preventCancelSkirmishWait: (name) =>
            `${name} può impedire l’annullamento della schermaglia…`,
        revealHandMayDiscard:
            'Carte rivelate. Cliccane una per scartarla, o conferma senza scartare.',
        revealHandView: 'Mano rivelata. Consulta le carte poi conferma.',
        revealDeckTop:
            'Carte rivelate dalla cima del mazzo avversario. Conferma per applicare gli effetti.',
        revealOwnDeckTop:
            'Carte rivelate dalla cima del tuo mazzo. Conferma per continuare.',
        revealOrderBottom:
            'Clicca le carte nell’ordine in cui andranno in fondo al tuo mazzo.',
        revealChooseBonus: 'Scegli un Elfo per il bonus di forza.',
        revealHandWait: (name) => `${name} consulta la tua mano…`,
        revealCardsWait: (name) => `${name} consulta le carte rivelate…`,
        revealWaitOtherConfirm: (name) =>
            `${name} deve ancora confermare le carte rivelate.`,
        threatWoundsAssign: (n) =>
            `Un compagno o alleato è morto. Assegna ${n} ferita/e ai tuoi compagni.`,
        threatWoundsWait: 'I Popoli Liberi assegnano le ferite da minaccia…',
        siteWoundsAssign: (n) =>
            `Assegna ${n} ferita/e ai tuoi personaggi.`,
        siteWoundsWait: (name) => `${name} assegna le ferite del sito…`,
        placeSite1Body:
            'Scegli e piazza il tuo primo sito dal mazzo siti.',
        placeNextSiteBody:
            'Scegli e piazza il prossimo sito sulla casella inesplorata.',
        shadowRefillBody:
            'Clicca le carte in mano per scartarle se serve, poi conferma.',
        fpRefillBody:
            'Sistema la mano a massimo 8 carte e termina il turno.',
        yieldAssignmentAsk:
            'Lascia che l’Ombra assegni tutti gli altri servitori non assegnati?',
        shadowAssignYou:
            'Assegna i servitori restanti, o passa direttamente ai combattimenti.',
        shadowAssignWait: 'L’Ombra assegna i servitori restanti…',
        chooseTargetBody: 'Scegli un bersaglio.',
        chooseExertCompanion: 'Scegli un compagno da affaticare.',
        siteDecideWait: (name) => `${name} decide se usare l’effetto del sito…`,
        optionalEffectHint:
            'Puoi attivare l’effetto opzionale di questa carta.',
        escapeCancelHint: ' Esc per annullare.',
        sitePhaseMode: {
            designateCompanions: (n) => `Designa ${n} compagni`,
            designateTarget: (n, target) => `Designa ${n} ${target}`,
            discardFromHand: (n) => `scarta ${n} carta/e`,
            removeBurdens: (n) => `rimuovi ${n} fardello/i`,
            playNazgul: 'gioca un Nazgûl',
            playMinion: 'gioca un servitore',
            playTarget: (target) => `gioca ${target}`,
            draw: (n) => `pesca ${n} carta/e`,
            discardCondition: 'scarta una condizione',
        },
    },
    bidding: {
        placeBid: (points) => `Punta ${points}`,
    },
    pointsFardeau: (n) =>
        n === 1 ? `${n} fardello` : `${n} fardelli`,
    rail: {
        drawDeck: 'Mazzo',
        drawDeckTitle: 'Mazzo — coperto, non consultabile',
        discard: 'Scarti',
        cemetery: 'Pila dei morti',
        removed: (n) => `Rimosse dal gioco · ${n}`,
        threatOne: '1 minaccia',
        threats: (n) => `${n} minacce`,
        threatLimit: (n) => `limite ${n} compagni`,
        advPrefix: 'Avv. ',
        empty: 'vuoto',
        cardsCount: (n) => `${n} carte`,
        initiative: 'Iniziativa',
        initiativeTitle:
            'I Popoli Liberi hanno l’iniziativa con almeno 4 carte in mano; altrimenti l’Ombra.',
        journal: 'Diario',
        chat: 'Chat',
        filterFeed: 'Filtra il diario',
        chatMessages: 'Messaggi di chat',
        gameJournal: 'Diario di partita',
        noChat: 'Nessun messaggio di chat',
        writePlaceholder: 'Scrivi…',
        chatUnavailable: 'Chat non disponibile',
        chatMessageAria: 'Messaggio di chat',
        send: 'Invia',
        playerFallback: (id) => `Giocatore ${id}`,
        journalCapReached: (n) =>
            `Limite di memoria del diario raggiunto (${n} righe). Le voci più vecchie sono state rimosse.`,
    },
    overlay: {
        emptyPile: 'Questa pila è vuota.',
        noCards: 'Nessuna carta',
        cardsOrder: (n) =>
            n === 1
                ? '1 carta · ordine: cima della pila per prima'
                : `${n} carte · ordine: cima della pila per prima`,
        cardsPick: (n) =>
            `${n} cart${n > 1 ? 'e' : 'a'} · scegli una carta giocabile`,
        copies: (n) => `${n} esemplari`,
        myDiscard: 'I miei scarti',
        myCemetery: 'La mia pila dei morti',
        opponentDiscard: 'Scarti avversari',
        opponentCemetery: 'Pila dei morti avversaria',
        myRemoved: 'Le mie carte rimosse',
        opponentRemoved: 'Carte avversarie rimosse',
        deckOrDiscard: 'Mazzo o scarti',
        deck: 'Mazzo',
        yourDiscard: 'I tuoi scarti',
        revealedCards: 'Carte rivelate',
        opponentHandRevealed: 'Mano avversaria rivelata',
    },
    dormantFellowship: {
        banner: (n) =>
            `🛡️ Compagnia a riposo (${n} compagn${n > 1 ? 'i' : 'o'})`,
        collapse: 'Clicca per ridurre 🔼',
        expand: 'Clicca per ispezionare 🔽',
        empty: 'Nessun compagno.',
    },
    roamingPenalty: 'Penalità di erranza (+2 Crepuscolo)',
    gameEnd: {
        youWin: 'Hai vinto la partita',
        namedWins: (name) => `${name} vince la partita`,
        newGame: 'Nuova partita',
        watchBoard: 'Guarda il tavolo',
        siteNine: (name, female) =>
            female
                ? `${name}, con l’aiuto dei suoi compagni, ha distrutto l’Anello di Sauron.`
                : `${name}, con l’aiuto dei suoi compagni, ha distrutto l’Anello di Sauron.`,
        corruption: (name, female) =>
            female
                ? `${name} è stata corrotta dalla volontà dell’Anello.`
                : `${name} è stato corrotto dalla volontà dell’Anello.`,
        ringBearerKilled: (name) =>
            `${name} è soccombuto alle ferite.`,
    },
};

const es: ChromeMessages = {
    phases: {
        setup: 'Preparación',
        fellowship: 'Fase de Comunidad',
        shadow: 'Fase de Sombra',
        maneuver: 'Fase de Maniobra',
        archery: 'Fase de Arquería',
        assignment: 'Fase de Asignación',
        skirmish: 'Fase de Escaramuza',
        regroup: 'Fase de Reagrupación',
        short: {
            setup: 'Preparación',
            fellowship: 'Comunidad',
            shadow: 'Sombra',
            maneuver: 'Maniobra',
            archery: 'Arquería',
            assignment: 'Asignación',
            skirmish: 'Escaramuza',
            regroup: 'Reagrupación',
        },
    },
    banner: {
        phase: 'Fase:',
        activePlayer: 'Jugador activo:',
        endFellowship: 'Terminar la fase de Compañía',
        endShadow: 'Terminar la fase de Sombra',
        validateShadowHand: 'Validar la mano (Sombra)',
        moveToSite: 'Avanzar hasta el próximo sitio',
        endTurn: 'Terminar tu turno',
        validateHandEndTurn: 'Validar tu mano y terminar tu turno',
    },
    common: {
        pass: 'Pasar',
        cancel: 'Cancelar',
        confirm: 'Validar',
        activateEffect: 'Activar el efecto',
        close: 'Cerrar',
        you: 'Tú',
        freePeoples: 'Pueblos Libres',
        shadow: 'Sombra',
        waitingFor: (name) => `Esperando a ${name}…`,
        escapeToCancel: ' Esc para cancelar.',
        twilightPool: 'Reserva crepuscular',
        twilight: 'crepúsculo',
        twilights: 'crepúsculo',
        faceDownCard: 'Carta boca abajo',
        burdenToken: 'Carga',
    },
    toast: {
        actionRequired: 'ACCIÓN REQUERIDA',
        lobby: 'ANTESALA',
        lobbyWaiting:
            'Tu mazo aún no está en la mesa. Confírmalo para continuar.',
        lobbyReadyWaiting: (name) => `Mazo listo. Esperando a ${name}…`,
        lobbyCampsHint:
            'Los bandos (Pueblos Libres / Sombra) se eligen después de la puja de cargas.',
        lobbyConfirmDeck: 'Confirmar mi mazo',
        lobbySelectDeck: 'Seleccionar tu mazo',
        lobbyDeckInvalid: (detail) => `Mazo rechazado: ${detail}`,
        lobbyFormatMismatch: (format) =>
            `Tu mazo actual no es legal en ${format}. Elige otro mazo para jugar esta partida.`,
        burdenBid: 'PUJA DE CARGAS',
        burdenBidBody:
            'Puja cargas para decidir quién elige al primer jugador.',
        chooseFirst: 'ELEGIR PRIMER JUGADOR',
        chooseFirstWin: '¡Ganaste la puja! Elige tu bando.',
        chooseFirstWait: 'Esperando la elección del primer jugador…',
        chooseFirstWaitNamed: (name) =>
            `${name} elige quién toma los Pueblos Libres…`,
        mulligan: 'MULLIGAN',
        mulliganBody:
            'Mira tu mano de 8 cartas. ¿La conservas o haces mulligan?',
        mulliganWait: 'Esperando la decisión de mulligan…',
        muster: 'RECLUTA',
        musterBody: (n) =>
            `Tienes ${n} carta${n > 1 ? 's' : ''} Recluta. Puedes descartar hasta ${n} carta${n > 1 ? 's' : ''} para robar esa misma cantidad.`,
        forcedChoice: 'ELECCIÓN FORZADA',
        toPlayCost: 'COSTE PARA JUGAR',
        chooseOption: 'Elige una opción.',
        exert: 'AGOTAR',
        discard: 'DESCARTAR',
        siteEffect: 'EFECTO DEL SITIO',
        siteEffectLeft: 'EFECTO DEL SITIO ABANDONADO',
        siteEffectOptional: 'Puedes usar el efecto opcional de este sitio.',
        siteFollowerExert:
            'Puedes agotar un compañero tras la transferencia.',
        startOfPhase: 'INICIO DE FASE',
        response: 'RESPUESTA',
        startOfSkirmish: 'INICIO DE ESCARAMUZA',
        eachTime: 'CADA VEZ',
        whenYouPlay: 'CUANDO JUEGAS',
        optionalEffect: 'EFECTO OPCIONAL',
        reveal: 'REVELACIÓN',
        threats: 'AMENAZAS',
        siteWounds: 'HERIDAS DEL SITIO',
        yourTurnToRespond: 'TE TOCA RESPONDER',
        yourTurnToAct: 'TURNO DE ACCIÓN',
        respondOrPass: 'Te toca responder o pasar.',
        actOrPass: (phaseLabel) =>
            `Juega acciones/cartas de ${phaseLabel.trim() || 'fase'}, o pasa.`,
        siteChoice: 'ELEGIR SITIO',
        siteChoiceN: (n) => `ELEGIR SITIO ${n}`,
        shadowRefill: 'RECOMPOSICIÓN DE MANO SOMBRA',
        fpRefill: 'RECOMPOSICIÓN DE MANO PUEBLOS LIBRES',
        assignment: 'ASIGNACIÓN',
        stack: 'APILAR',
        replaceSite: 'REEMPLAZAR UN SITIO',
        playOnSite: 'JUGAR SOBRE UN SITIO',
        stackOnSite: 'APILAR SOBRE UN SITIO',
        playFromStack: 'JUGAR DESDE LA PILA',
        sanctuary: 'SANTUARIO',
        chooseTarget: 'ELEGIR OBJETIVO',
        pendingCard: 'CARTA EN CURSO',
        playFirstFp: 'Jugar primero (Pueblos Libres)',
        playSecondShadow: 'Jugar segundo (Sombra)',
        keepHand: 'Conservar mi mano',
        mulliganDraw: 'Mulligan (8 nuevas)',
        validateDrawn: (n) => `Validar (${n} robada${n > 1 ? 's' : ''})`,
        ignoreMuster: 'Ignorar Recluta',
        endStartOfPhase: 'Terminar inicio de fase',
        validate: 'Validar',
        proceedToSkirmishes: 'Pasar a las escaramuzas',
        validateWithoutDiscard: 'Validar sin descartar',
        validateReveal: 'Validar revelación',
        preventTwilight: (n) =>
            `Impedir (−${n} crepúsculo)`,
        preventBurdens: (n) =>
            `Impedir (+${n} carga${n > 1 ? 's' : ''})`,
        preventDiscardUnbound:
            'Impedir (descartar un compañero no vinculado)',
        preventExertCompanion: 'Impedir (agotar este compañero)',
        preventWoundBearer: 'Impedir (herir al Portador)',
        passPlayNothing: 'PASAR',
        leaveShadowAssign: 'Deja que la Sombra asigne esbirros…',
        assignRemaining: 'Asigna tus esbirros restantes, o valida.',
        discardPossessionOrCondition: 'Descarta una posesión o condición.',
        exertAMan: 'Agota a un Hombre.',
        fpChooseDiscard:
            'Los Pueblos Libres eligen una posesión o condición para descartar…',
        fpChooseExertMan:
            'Los Pueblos Libres eligen a un Hombre que agotar…',
        shadowChooseCondition: 'La Sombra elige una condición para descartar…',
                discardConditionInPlay: 'Descarta una situación en juego.',
        gameInProgress: 'Partida en curso',
        deadPileRemoveYou: 'Coloca fuera de juego una carta de tu pila de muertos.',
        deadPileRemoveWait:
            'Los Pueblos Libres colocan fuera de juego una carta de su pila de muertos…',
        preventAssignWait:
            'Los Pueblos Libres deciden si impiden la asignación…',
        preventExhaustWait:
            'Los Pueblos Libres deciden si impiden el agotamiento…',
        preventThreatsWait:
            'Los Pueblos Libres deciden si impiden las amenazas…',
        preventCancelSkirmishWait: (name) =>
            `${name} puede impedir la cancelación de escaramuza…`,
        revealHandMayDiscard:
            'Cartas reveladas. Haz clic en una para descartarla, o valida sin descartar.',
        revealHandView: 'Mano revelada. Consulta las cartas y valida.',
        revealDeckTop:
            'Cartas reveladas de la cima del mazo rival. Valida para aplicar los efectos.',
        revealOwnDeckTop:
            'Cartas reveladas de encima de tu mazo. Valida para continuar.',
        revealOrderBottom:
            'Haz clic en las cartas en el orden en que irán debajo de tu mazo.',
        revealChooseBonus: 'Elige un Elfo para el bonus de fuerza.',
        revealHandWait: (name) => `${name} consulta tu mano…`,
        revealCardsWait: (name) => `${name} consulta las cartas reveladas…`,
        revealWaitOtherConfirm: (name) =>
            `${name} aún debe validar las cartas reveladas.`,
        threatWoundsAssign: (n) =>
            `Un compañero o aliado ha muerto. Asigna ${n} herida(s) a tus compañeros.`,
        threatWoundsWait:
            'Los Pueblos Libres asignan las heridas de amenazas…',
        siteWoundsAssign: (n) =>
            `Asigna ${n} herida(s) a tus personajes.`,
        siteWoundsWait: (name) => `${name} asigna las heridas del sitio…`,
        placeSite1Body:
            'Elige y coloca tu primer sitio desde tu mazo de sitios.',
        placeNextSiteBody:
            'Elige y coloca el siguiente sitio en la casilla inexplorada.',
        shadowRefillBody:
            'Haz clic en cartas de tu mano para descartar si hace falta, luego valida.',
        fpRefillBody:
            'Ajusta tu mano a máximo 8 cartas y termina el turno.',
        yieldAssignmentAsk:
            '¿Dejar que la Sombra asigne el resto de esbirros no asignados?',
        shadowAssignYou:
            'Asigna tus esbirros restantes, o pasa directamente a los combates.',
        shadowAssignWait: 'La Sombra asigna los esbirros restantes…',
        chooseTargetBody: 'Elige un objetivo.',
        chooseExertCompanion: 'Elige un compañero para agotar.',
        siteDecideWait: (name) => `${name} decide si usar el efecto del sitio…`,
        optionalEffectHint:
            'Puedes activar el efecto opcional de esta carta.',
        escapeCancelHint: ' Esc para cancelar.',
        sitePhaseMode: {
            designateCompanions: (n) => `Designa ${n} compañero(s)`,
            designateTarget: (n, target) => `Designa ${n} ${target}`,
            discardFromHand: (n) => `descarta ${n} carta(s)`,
            removeBurdens: (n) => `quita ${n} carga(s)`,
            playNazgul: 'juega un Nazgûl',
            playMinion: 'juega un esbirro',
            playTarget: (target) => `juega ${target}`,
            draw: (n) => `roba ${n} carta(s)`,
            discardCondition: 'descarta una condición',
        },
    },
    bidding: {
        placeBid: (points) => `Pujar ${points}`,
    },
    pointsFardeau: (n) => (n === 1 ? `${n} carga` : `${n} cargas`),
    rail: {
        drawDeck: 'Mazo',
        drawDeckTitle: 'Mazo — boca abajo, no consultable',
        discard: 'Descarte',
        cemetery: 'Pila de muertos',
        removed: (n) => `Retiradas del juego · ${n}`,
        threatOne: '1 amenaza',
        threats: (n) => `${n} amenazas`,
        threatLimit: (n) => `límite ${n} compañeros`,
        advPrefix: 'Riv. ',
        empty: 'vacío',
        cardsCount: (n) => `${n} cartas`,
        initiative: 'Iniciativa',
        initiativeTitle:
            'Los Pueblos Libres tienen la iniciativa con al menos 4 cartas en mano; si no, la Sombra.',
        journal: 'Diario',
        chat: 'Chat',
        filterFeed: 'Filtrar el diario',
        chatMessages: 'Mensajes de chat',
        gameJournal: 'Diario de la partida',
        noChat: 'Ningún mensaje de chat',
        writePlaceholder: 'Escribir…',
        chatUnavailable: 'Chat no disponible',
        chatMessageAria: 'Mensaje de chat',
        send: 'Enviar',
        playerFallback: (id) => `Jugador ${id}`,
        journalCapReached: (n) =>
            `Límite de memoria del diario alcanzado (${n} líneas). Se han eliminado las entradas más antiguas.`,
    },
    overlay: {
        emptyPile: 'Esta pila está vacía.',
        noCards: 'Ninguna carta',
        cardsOrder: (n) =>
            n === 1
                ? '1 carta · orden: la cima primero'
                : `${n} cartas · orden: la cima primero`,
        cardsPick: (n) =>
            `${n} carta${n > 1 ? 's' : ''} · elige una carta jugable`,
        copies: (n) => `${n} ejemplares`,
        myDiscard: 'Mi descarte',
        myCemetery: 'Mi pila de muertos',
        opponentDiscard: 'Descarte rival',
        opponentCemetery: 'Pila de muertos rival',
        myRemoved: 'Mis cartas retiradas',
        opponentRemoved: 'Cartas rivales retiradas',
        deckOrDiscard: 'Mazo o descarte',
        deck: 'Mazo',
        yourDiscard: 'Tu descarte',
        revealedCards: 'Cartas reveladas',
        opponentHandRevealed: 'Mano rival revelada',
    },
    dormantFellowship: {
        banner: (n) =>
            `🛡️ Compañía en reposo (${n} compañero${n > 1 ? 's' : ''})`,
        collapse: 'Haz clic para reducir 🔼',
        expand: 'Haz clic para inspeccionar 🔽',
        empty: 'Ningún compañero.',
    },
    roamingPenalty: 'Penalización de errante (+2 Crepúsculo)',
    gameEnd: {
        youWin: 'Ganas la partida',
        namedWins: (name) => `${name} gana la partida`,
        newGame: 'Nueva partida',
        watchBoard: 'Ver el tablero',
        siteNine: (name, female) =>
            female
                ? `${name}, con la ayuda de sus compañeros, destruyó el Anillo de Sauron.`
                : `${name}, con la ayuda de sus compañeros, destruyó el Anillo de Sauron.`,
        corruption: (name, female) =>
            female
                ? `${name} fue corrompida por la voluntad del Anillo.`
                : `${name} fue corrompido por la voluntad del Anillo.`,
        ringBearerKilled: (name) =>
            `${name} sucumbió a sus heridas.`,
    },
};

export const CHROME_MESSAGES: Record<SupportedLanguage, ChromeMessages> = {
    fr,
    en,
    de,
    it,
    es,
};

export function shortPhaseLabel(
    chrome: ChromeMessages,
    phaseKey: string
): string {
    const key = phaseKey.toLowerCase() as keyof ChromeMessages['phases']['short'];
    return chrome.phases.short[key] || phaseKey;
}

export function longPhaseLabel(
    chrome: ChromeMessages,
    phaseKey: string
): string {
    const key = phaseKey.toLowerCase() as keyof Omit<
        ChromeMessages['phases'],
        'short'
    >;
    const value = chrome.phases[key];
    return typeof value === 'string' ? value : phaseKey;
}
