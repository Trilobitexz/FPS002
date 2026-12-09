(() => {
    window.FPS002_DATA = Object.freeze({
        storageKeys: Object.freeze({
            settings: 'fps002-game-settings-v1',
            bestScore: 'fps002-best-score-v1'
        }),
        defaultSettings: Object.freeze({
            sensitivity: 1,
            fieldOfView: 75,
            audioVolume: 0.35,
            reduceMotion: false
        }),
        upgrades: Object.freeze([
            { id: 'damage', title: '強化武器核心', description: '所有武器傷害提高 18%。', icon: '01' },
            { id: 'hull', title: '裝甲擴充', description: '最大生命值增加 30，並完全修復機體。', icon: '02' },
            { id: 'agility', title: '推進器超頻', description: '平面移動與衝刺速度提高 12%。', icon: '03' },
            { id: 'cooldown', title: '冷卻迴路', description: '超新星與軌道炮冷卻時間縮短 15%。', icon: '04' },
            { id: 'armor', title: '偏轉護盾', description: '受到的傷害降低 8%。', icon: '05' },
            { id: 'guidance', title: '鎖定演算', description: '導引彈轉向更靈敏，自動鎖定距離增加 20%。', icon: '06' }
        ]),
        sounds: Object.freeze({
            wave: { type: 'sawtooth', startHz: 260, endHz: 520, duration: 0.24, gain: 0.08 },
            waveClear: { type: 'sine', startHz: 420, endHz: 880, duration: 0.32, gain: 0.1 },
            boss: { type: 'square', startHz: 120, endHz: 48, duration: 0.7, gain: 0.14 },
            upgrade: { type: 'triangle', startHz: 520, endHz: 1040, duration: 0.22, gain: 0.1 },
            fire: { type: 'sawtooth', startHz: 240, endHz: 90, duration: 0.08, gain: 0.035 },
            beam: { type: 'sawtooth', startHz: 700, endHz: 110, duration: 0.28, gain: 0.08 },
            hit: { type: 'square', startHz: 180, endHz: 55, duration: 0.18, gain: 0.09 },
            dash: { type: 'triangle', startHz: 160, endHz: 680, duration: 0.16, gain: 0.07 },
            skill: { type: 'sawtooth', startHz: 90, endHz: 720, duration: 0.48, gain: 0.1 },
            enemyShot: { type: 'square', startHz: 150, endHz: 80, duration: 0.09, gain: 0.025 }
        })
    });
})();
