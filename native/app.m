#import <Cocoa/Cocoa.h>
#import <CoreText/CoreText.h>
extern char *scene(double, double);
extern void release_scene(char *);
extern bool action(int), tick(void), pending(void);
extern void import_file(const char *);

static NSString *assets;
static NSRect rect(NSArray *r) {
  return NSMakeRect([r[0] doubleValue], [r[1] doubleValue], [r[2] doubleValue],
                    [r[3] doubleValue]);
}
static NSColor *color(NSString *s) {
  static NSMutableDictionary *cache;
  if (!cache)
    cache = [NSMutableDictionary new];
  if (!cache[s]) {
    unsigned long v = strtoul(s.UTF8String, NULL, 16);
    if (s.length == 6)
      v = (v << 8) | 255;
    cache[s] = [NSColor colorWithSRGBRed:((v >> 24) & 255) / 255.
                                   green:((v >> 16) & 255) / 255.
                                    blue:((v >> 8) & 255) / 255.
                                   alpha:(v & 255) / 255.];
  }
  return cache[s];
}
static NSFont *font(CGFloat size, int weight) {
  static NSMutableDictionary *fonts;
  if (!fonts)
    fonts = [NSMutableDictionary new];
  NSNumber *key = @(size * 1000 + weight);
  if (!fonts[key]) {
    NSFontDescriptor *desc =
        [NSFontDescriptor fontDescriptorWithFontAttributes:@{
          NSFontNameAttribute : @"Manrope-ExtraLight",
          NSFontVariationAttribute : @{@(0x77676874) : @(weight)}
        }];
    fonts[key] = [NSFont fontWithDescriptor:desc size:size]
                     ?: [NSFont systemFontOfSize:size];
  }
  return fonts[key];
}
static CGFloat label(NSString *s, CGFloat x, CGFloat y, int size, int weight,
                     NSString *fg, int align) {
  NSFont *f = font(size, weight);
  NSDictionary *attrs = @{
    NSFontAttributeName : f,
    NSForegroundColorAttributeName : color(fg),
    NSKernAttributeName : @(size == 29 && weight == 700            ? -1.
                            : size == 19 && [fg isEqual:@"f6f6fa"] ? -.4
                                                                   : 0.)
  };
  NSSize dim = [s sizeWithAttributes:attrs];
  CGFloat left = x - (align + 1) * dim.width / 2.;
  [s drawAtPoint:NSMakePoint(left, round(y - dim.height / 2. - .6))
      withAttributes:attrs];
  return left + dim.width;
}
static void icon(NSArray *op) {
  static NSMutableDictionary *cache;
  if (!cache)
    cache = [NSMutableDictionary new];
  NSString *name = op[3], *fg = op[5];
  if (!cache[name]) {
    NSString *path = [assets
        stringByAppendingPathComponent:[name stringByAppendingString:@".png"]];
    cache[name] = [[NSImage alloc] initWithContentsOfFile:path];
  }
  NSImage *image = cache[name];
  double w = [op[4] doubleValue], h = [name isEqual:@"logo"] ? 30 : w;
  NSRect r = NSMakeRect([op[1] doubleValue] - w / 2,
                        [op[2] doubleValue] - h / 2, w, h);
  if (!fg.length) {
    [image drawInRect:r
              fromRect:NSZeroRect
             operation:NSCompositingOperationSourceOver
              fraction:1
        respectFlipped:YES
                 hints:nil];
    return;
  }
  CGContextRef ctx = NSGraphicsContext.currentContext.CGContext;
  CGContextSaveGState(ctx);
  CGContextTranslateCTM(ctx, r.origin.x, NSMaxY(r));
  CGContextScaleCTM(ctx, 1, -1);
  CGRect bounds = CGRectMake(0, 0, w, h);
  CGContextClipToMask(
      ctx, bounds, [image CGImageForProposedRect:NULL context:nil hints:nil]);
  [color(fg) setFill];
  CGContextFillRect(ctx, bounds);
  CGContextRestoreGState(ctx);
}
static void box(NSArray *op) {
  NSRect r = rect(op[1]);
  CGFloat rad = [op[2] doubleValue];
  NSString *fill = op[3], *stroke = op[4];
  NSBezierPath *path = [NSBezierPath bezierPathWithRoundedRect:r
                                                       xRadius:rad
                                                       yRadius:rad];
  if ([fill isEqual:@"hero"]) {
    [NSGraphicsContext saveGraphicsState];
    [path addClip];
    NSGradient *g = [[NSGradient alloc]
        initWithColorsAndLocations:color(@"1d2624"), 0., color(@"1c1c20"), .48,
                                   color(@"261f23"), 1., nil];
    [g drawInRect:r angle:28];
    [NSGraphicsContext restoreGraphicsState];
  } else if (fill.length) {
    [color(fill) setFill];
    [path fill];
  }
  if (stroke.length) {
    [color(stroke) setStroke];
    [[NSBezierPath bezierPathWithRoundedRect:NSInsetRect(r, .5, .5)
                                     xRadius:rad - .5
                                     yRadius:rad - .5] stroke];
  }
}
static void chart(NSArray *op) {
  BOOL ring = [op[0] isEqual:@"ring"];
  id ratio = op[ring ? 3 : 2];
  BOOL empty = ratio == NSNull.null;
  double v = empty ? 0 : [ratio doubleValue];
  [color(empty ? @"343439" : @"ff7479") setFill];
  if (ring) {
    CGFloat x = [op[1] doubleValue], y = [op[2] doubleValue];
    [[NSBezierPath
        bezierPathWithOvalInRect:NSMakeRect(x - 65, y - 65, 130, 130)] fill];
    if (v > 0) {
      NSBezierPath *sector = [NSBezierPath bezierPath];
      [sector moveToPoint:NSMakePoint(x, y)];
      [sector appendBezierPathWithArcWithCenter:NSMakePoint(x, y)
                                         radius:65
                                     startAngle:-90
                                       endAngle:-90 + v * 360
                                      clockwise:NO];
      [sector closePath];
      [color(@"44df88") setFill];
      [sector fill];
    }
    [color(@"1b1b1f") setFill];
    [[NSBezierPath
        bezierPathWithOvalInRect:NSMakeRect(x - 55, y - 55, 110, 110)] fill];
  } else {
    NSRect r = rect(op[1]);
    [NSGraphicsContext saveGraphicsState];
    [[NSBezierPath bezierPathWithRoundedRect:r xRadius:5 yRadius:5] addClip];
    NSRectFill(r);
    r.size.width *= v;
    [color(@"44df88") setFill];
    NSRectFill(r);
    [NSGraphicsContext restoreGraphicsState];
  }
}
static void drawOutline(NSRect r) {
  NSBezierPath *b =
      [NSBezierPath bezierPathWithRoundedRect:NSInsetRect(r, -2, -2)
                                      xRadius:7
                                      yRadius:7];
  b.lineWidth = 2;
  [NSColor.whiteColor setStroke];
  [b stroke];
}
bool alert(const char *title, const char *body, bool confirm) {
  NSAlert *a = [NSAlert new];
  a.messageText = @(title);
  a.informativeText = @(body);
  [a addButtonWithTitle:confirm ? @"Import" : @"OK"];
  if (confirm)
    [a addButtonWithTitle:@"Cancel"];
  return [a runModal] == NSAlertFirstButtonReturn;
}
@interface Dashboard : NSView <NSWindowDelegate, NSApplicationDelegate>
@property NSDictionary *data;
@property NSInteger hover, focus;
@property NSTrackingArea *area;
- (void)performAction:(NSInteger)n;
@end
// Expose the same hit targets used by pointer and keyboard navigation to
// VoiceOver.
@interface DashboardButton : NSAccessibilityElement
@property(weak) Dashboard *dashboard;
@property NSArray *hit;
@end
@implementation DashboardButton
- (BOOL)accessibilityPerformPress {
  Dashboard *view = self.dashboard;
  if (!view || ![view.data[@"hits"] containsObject:self.hit])
    return NO;
  [view performAction:[self.hit[2] integerValue]];
  return YES;
}
@end
@implementation Dashboard
- (BOOL)isAccessibilityElement {
  return YES;
}
- (NSString *)accessibilityRole {
  return NSAccessibilityGroupRole;
}
- (NSArray *)accessibilityChildren {
  NSMutableArray *children = [NSMutableArray new];
  for (NSArray *hit in _data[@"hits"]) {
    NSRect screen = [self.window
        convertRectToScreen:[self convertRect:rect(hit[0]) toView:nil]];
    DashboardButton *button =
        [DashboardButton accessibilityElementWithRole:NSAccessibilityButtonRole
                                                frame:screen
                                                label:hit[1]
                                               parent:self];
    button.dashboard = self;
    button.hit = hit;
    [children addObject:button];
  }
  return children;
}
- (BOOL)isFlipped {
  return YES;
}
- (BOOL)acceptsFirstResponder {
  return YES;
}
- (BOOL)isOpaque {
  return YES;
}
- (void)refresh {
  NSSize size = self.enclosingScrollView.contentSize;
  if (size.width < 1)
    return;
  [self removeAllToolTips];
  char *s = scene(size.width, size.height);
  _data = [NSJSONSerialization
      JSONObjectWithData:[NSData dataWithBytes:s length:strlen(s)]
                 options:0
                   error:nil];
  release_scene(s);
  self.frameSize = NSMakeSize(size.width, [_data[@"height"] doubleValue]);
  if ([_data[@"modal"] boolValue] && [_data[@"hits"] count]) {
    NSRect bounds = NSZeroRect;
    for (NSArray *hit in _data[@"hits"])
      bounds = NSUnionRect(bounds, rect(hit[0]));
    [self scrollRectToVisible:NSInsetRect(bounds, -10, -20)];
  }
  for (NSArray *hit in _data[@"hits"])
    [self addToolTipRect:rect(hit[0]) owner:hit[1] userData:NULL];
  _hover = -1;
  _focus = -1;
  [self.window invalidateCursorRectsForView:self];
  self.needsDisplay = YES;
}
- (void)windowDidResize:(NSNotification *)note {
  [self refresh];
}
- (void)resetCursorRects {
  for (NSArray *hit in _data[@"hits"])
    [self addCursorRect:rect(hit[0]) cursor:NSCursor.pointingHandCursor];
}
- (void)updateTrackingAreas {
  [super updateTrackingAreas];
  if (_area)
    [self removeTrackingArea:_area];
  _area = [[NSTrackingArea alloc]
      initWithRect:NSZeroRect
           options:NSTrackingMouseMoved | NSTrackingMouseEnteredAndExited |
                   NSTrackingActiveInKeyWindow | NSTrackingInVisibleRect
             owner:self
          userInfo:nil];
  [self addTrackingArea:_area];
}
- (NSInteger)indexAt:(NSEvent *)event {
  NSPoint pt = [self convertPoint:event.locationInWindow fromView:nil];
  for (NSArray *hit in _data[@"hits"])
    if (NSPointInRect(pt, rect(hit[0])))
      return [hit[2] integerValue];
  return -1;
}
- (void)mouseExited:(NSEvent *)event {
  _hover = -1;
  self.needsDisplay = YES;
}
- (void)mouseMoved:(NSEvent *)event {
  NSInteger n = [self indexAt:event];
  if (n != _hover) {
    _hover = n;
    self.needsDisplay = YES;
  }
}
- (void)performAction:(NSInteger)n {
  if (action((int)n)) {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.allowsMultipleSelection = NO;
    if ([panel runModal] == NSModalResponseOK)
      import_file(panel.URL.fileSystemRepresentation);
  }
  [self refresh];
}
- (void)mouseDown:(NSEvent *)event {
  [self.window makeFirstResponder:self];
  NSInteger n = [self indexAt:event];
  if (n >= 0 || [_data[@"modal"] boolValue])
    [self performAction:n];
}
- (void)keyDown:(NSEvent *)event {
  NSInteger count = [_data[@"hits"] count];
  if (event.keyCode == 48 && count) {
    NSInteger step = (event.modifierFlags & NSEventModifierFlagShift) ? -1 : 1;
    _focus = (_focus < 0 ? (step < 0 ? count - 1 : 0)
                         : (_focus + count + step) % count);
    [self scrollRectToVisible:rect(_data[@"hits"][_focus][0])];
    self.needsDisplay = YES;
    return;
  }
  if ((event.keyCode == 36 || event.keyCode == 49) && _focus >= 0) {
    [self performAction:_focus];
    return;
  }
  if ([_data[@"modal"] boolValue]) {
    NSDictionary *keys = @{
      @53 : @-1,
      @123 : @-2,
      @124 : @-3,
      @126 : @-4,
      @125 : @-5,
      @116 : @-6,
      @121 : @-7,
      @36 : @-8
    };
    NSNumber *n = keys[@(event.keyCode)];
    if (n) {
      [self performAction:n.integerValue];
      return;
    }
  }
  [super keyDown:event];
}
- (void)drawRect:(NSRect)dirty {
  [color(@"101012") setFill];
  NSRectFill(dirty);
  CGFloat end = 0, mid = 0;
  for (NSArray *op in _data[@"ops"]) {
    NSString *kind = op[0];
    if ([kind isEqual:@"rect"])
      box(op);
    else if ([kind isEqual:@"outline"])
      drawOutline(rect(op[1]));
    else if ([kind isEqual:@"text"]) {
      mid = [op[2] doubleValue];
      end = label(op[3], [op[1] doubleValue], mid, [op[4] intValue],
                  [op[5] intValue], op[6], [op[7] intValue]);
    } else if ([kind isEqual:@"after"])
      label(op[1], end + 10, mid, 13, 550, @"aaa9b4", -1);
    else if ([kind isEqual:@"icon"])
      icon(op);
    else if ([kind isEqual:@"paragraph"])
      [op[2] drawInRect:rect(op[1])
          withAttributes:@{
            NSFontAttributeName : font(13, 550),
            NSForegroundColorAttributeName : color(@"aaa9b4")
          }];
    else
      chart(op);
  }
  for (NSInteger i = 0; i < 2; i++) {
    NSInteger index = i ? _focus : _hover;
    if (index < 0)
      continue;
    NSRect r = rect(_data[@"hits"][index][0]);
    if (r.size.width < 25 || i)
      drawOutline(r);
    else {
      [color(@"ffffff12") setFill];
      [[NSBezierPath bezierPathWithRoundedRect:r xRadius:11 yRadius:11] fill];
    }
  }
}
- (NSApplicationTerminateReply)applicationShouldTerminate:
    (NSApplication *)sender {
  if (!pending())
    return NSTerminateNow;
  NSAlert *a = [NSAlert new];
  a.messageText = @"Changes are still waiting to sync.";
  [a addButtonWithTitle:@"Keep MyDay open"];
  [a addButtonWithTitle:@"Quit and discard changes"];
  return [a runModal] == NSAlertFirstButtonReturn ? NSTerminateCancel
                                                  : NSTerminateNow;
}
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:
    (NSApplication *)sender {
  return YES;
}
- (BOOL)applicationShouldHandleReopen:(NSApplication *)sender
                    hasVisibleWindows:(BOOL)visible {
  if (!visible)
    [self.window makeKeyAndOrderFront:nil];
  return YES;
}
- (BOOL)windowShouldClose:(NSWindow *)sender {
  if ([NSProcessInfo.processInfo.arguments containsObject:@"--standalone"]) {
    [sender orderOut:nil];
  } else
    [NSApp terminate:nil];
  return NO;
}
@end
void run_app(const char *path, double width, double height) {
  @autoreleasepool {
    NSApplication *app = [NSApplication sharedApplication];
    BOOL capture = strlen(path) > 0;
    [app setActivationPolicy:capture ? NSApplicationActivationPolicyProhibited
                                     : NSApplicationActivationPolicyRegular];
    app.appearance = [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
    assets = NSBundle.mainBundle.resourcePath;
    if (![[NSFileManager defaultManager]
            fileExistsAtPath:
                [assets stringByAppendingPathComponent:@"Manrope.ttf"]])
      assets = @ASSET_DIR;
    CTFontManagerRegisterFontsForURL(
        (__bridge CFURLRef)[NSURL
            fileURLWithPath:[assets
                                stringByAppendingPathComponent:@"Manrope.ttf"]],
        kCTFontManagerScopeProcess, NULL);
    NSRect frame = NSMakeRect(0, 0, width, height);
    NSWindow *window = [[NSWindow alloc]
        initWithContentRect:frame
                  styleMask:capture ? NSWindowStyleMaskBorderless
                                    : (NSWindowStyleMaskTitled |
                                       NSWindowStyleMaskClosable |
                                       NSWindowStyleMaskMiniaturizable |
                                       NSWindowStyleMaskResizable)
                    backing:NSBackingStoreBuffered
                      defer:NO];
    window.title =
        [NSProcessInfo.processInfo.arguments containsObject:@"--demo"]
            ? @"MyDay — Demo (changes are temporary)"
            : @"MyDay";
    window.releasedWhenClosed = NO;
    window.contentMinSize = NSMakeSize(640, 450);
    NSScrollView *scroll = [[NSScrollView alloc] initWithFrame:frame];
    scroll.hasVerticalScroller = !capture;
    scroll.autohidesScrollers = YES;
    scroll.scrollerStyle = NSScrollerStyleOverlay;
    scroll.drawsBackground = NO;
    Dashboard *view = [[Dashboard alloc] initWithFrame:frame];
    scroll.documentView = view;
    window.contentView = scroll;
    if (!capture)
      tick();
    window.delegate = view;
    app.delegate = view;
    [view refresh];
    if (capture) {
      NSBitmapImageRep *rep =
          [view bitmapImageRepForCachingDisplayInRect:view.bounds];
      [view cacheDisplayInRect:view.bounds toBitmapImageRep:rep];
      NSData *png = [rep representationUsingType:NSBitmapImageFileTypePNG
                                      properties:@{}];
      if (![png writeToFile:@(path) atomically:YES])
        exit(2);
      return;
    }
    NSMenu *bar = [NSMenu new];
    NSMenu *menu = [NSMenu new];
    NSMenuItem *item = [NSMenuItem new];
    [bar addItem:item];
    item.submenu = menu;
    [menu addItemWithTitle:@"Hide MyDay"
                    action:@selector(hide:)
             keyEquivalent:@"h"];
    [menu addItemWithTitle:@"Close Window"
                    action:@selector(performClose:)
             keyEquivalent:@"w"];
    [menu addItemWithTitle:@"Quit MyDay"
                    action:@selector(terminate:)
             keyEquivalent:@"q"];
    app.mainMenu = bar;
    [window center];
    [window makeKeyAndOrderFront:nil];
    [window makeFirstResponder:view];
    [app activateIgnoringOtherApps:YES];
    [NSTimer scheduledTimerWithTimeInterval:.25
                                    repeats:YES
                                      block:^(NSTimer *__unused t) {
                                        if (tick())
                                          [view refresh];
                                      }];
    [app run];
  }
}
