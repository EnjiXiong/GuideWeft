"""A bounded, window-local hold gesture; this module never captures audio."""


class HoldToTalk:
    def __init__(self, schedule, unschedule, start, finish, abort,
                 *, hold_ms=180, release_ms=35):
        self.schedule, self.unschedule = schedule, unschedule
        self.start, self.finish, self.abort = start, finish, abort
        self.hold_ms, self.release_ms = hold_ms, release_ms
        self.down = self.active = False
        self.start_timer = self.release_timer = None

    def _remove(self, name):
        timer = getattr(self, name)
        if timer is not None:
            self.unschedule(timer)
            setattr(self, name, None)

    def press(self):
        # Some X11 repeat sequences contain a release immediately before a press.
        # Coalesce that pair without restarting capture or submitting a fragment.
        self._remove('release_timer')
        if self.down:
            return
        self.down = True
        self.start_timer = self.schedule(self.hold_ms, self._start)

    def _start(self):
        self.start_timer = None
        if self.down:
            started = bool(self.start())
            if self.down:
                self.active = started
            elif started:
                self.abort()
        return False

    def release(self):
        if not self.down:
            return False
        if self.start_timer is not None:
            self._remove('start_timer')
            self.down = False
        elif self.release_timer is None:
            self.release_timer = self.schedule(self.release_ms, self._finish)
        return True

    def _finish(self):
        self.release_timer = None
        self.down = False
        active, self.active = self.active, False
        if active:
            self.finish()
        return False

    def cancel(self, *, notify=True, reset_key=False):
        self._remove('start_timer')
        self._remove('release_timer')
        active, self.active = self.active, False
        # Stop while the key is held must not allow key-repeat to start again.
        # Window focus loss clears the latch because its key-up may go elsewhere.
        if reset_key:
            self.down = False
        if active and notify:
            self.abort()
