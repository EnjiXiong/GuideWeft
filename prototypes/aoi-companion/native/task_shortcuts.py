"""Window-local one-shot key gestures; never observes global keyboard input."""


class ShortcutLatch:
    def __init__(self, schedule, unschedule, *, release_ms=35):
        self.schedule, self.unschedule = schedule, unschedule
        self.release_ms = release_ms
        self.down = set()
        self.releases = {}

    def press(self, key):
        timer = self.releases.pop(key, None)
        if timer is not None:
            self.unschedule(timer)
        if key in self.down:
            return False
        self.down.add(key)
        return True

    def release(self, key):
        if key not in self.down:
            return False
        if key not in self.releases:
            # X11 can emit a release/press pair for auto-repeat. A short deferred
            # release coalesces that pair without completing another task step.
            self.releases[key] = self.schedule(self.release_ms, self._released, key)
        return True

    def _released(self, key):
        self.releases.pop(key, None)
        self.down.discard(key)
        return False

    def reset(self):
        for timer in self.releases.values():
            self.unschedule(timer)
        self.releases.clear()
        self.down.clear()
