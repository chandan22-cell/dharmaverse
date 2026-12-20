import './styles.css';
import { DharmaVerseEngine } from './game/engine';
import { GameHud } from './ui/hud';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

let engineRef: DharmaVerseEngine | null = null;

const hud = new GameHud(hudRoot, {
  onSelectRealm: (realm) => engineRef?.startRealm(realm),
  onSwitchRealm: () => engineRef?.switchRealm(),
  onToggleMute: () => engineRef?.toggleMute(),
  onToggleBuild: () => engineRef?.toggleBuildMode(),
  onCallFormation: () => engineRef?.cycleFormation(),
  onInteractQuest: () => engineRef?.interactNearbyQuest(),
  onSelectQuestChoice: (choiceId) => engineRef?.selectQuestChoice(choiceId),
  onCloseQuest: () => engineRef?.closeQuestModal(),
  onRestart: () => engineRef?.restartRealm(),
  onReturnTitle: () => engineRef?.returnToTitle(),
});

engineRef = new DharmaVerseEngine(canvas, (snapshot) => {
  hud.update(snapshot);
});

window.addEventListener('beforeunload', () => {
  engineRef?.dispose();
});
