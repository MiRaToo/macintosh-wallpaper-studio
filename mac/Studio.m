#import <ScreenSaver/ScreenSaver.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <WebKit/WebKit.h>
#import "Artwork.h"
#import "Library.h"

static NSString *const libraryKey = @"MCSWallLibrary";
static NSString *const artKey = @"MCSWallArtwork";
static NSString *const nameKey = @"MCSWallName";
static NSString *const artChanged = @"studio.macintoshwallpaper.ScreenSaver.artChanged";
static NSString *const willStop = @"com.apple.screensaver.willstop";

@interface MCSWallScreenSaverView : ScreenSaverView <WKNavigationDelegate>
@property (strong) WKWebView *player;
@property (strong) NSWindow *panel;
@property (strong) MCSWallLibrary *draft;
@property (strong) NSPopUpButton *chooser;
@property (strong) NSButton *removeButton;
@property (strong) NSTextField *counter;
@property (strong) NSTextField *status;
@property BOOL retriedPlayback;
@end

@implementation MCSWallScreenSaverView

- (NSBundle *)bundle { return [NSBundle bundleForClass:MCSWallScreenSaverView.class]; }
- (ScreenSaverDefaults *)prefs {
    return [ScreenSaverDefaults defaultsForModuleWithName:self.bundle.bundleIdentifier];
}

- (MCSWallLibrary *)savedLibrary {
    ScreenSaverDefaults *prefs = self.prefs;
    return [[MCSWallLibrary alloc] initWithSnapshot:[prefs dataForKey:libraryKey]
        legacyArt:[prefs stringForKey:artKey] filename:[prefs stringForKey:nameKey]];
}

- (instancetype)initWithFrame:(NSRect)frame isPreview:(BOOL)preview {
    if ((self = [super initWithFrame:frame isPreview:preview])) {
        // WebKit owns the frame clock, so the host need not wake us at 60 fps.
        self.animationTimeInterval = 1.0;
        [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(artworkChanged:)
                                                  name:artChanged object:nil];
        // On some system versions a full-screen dismissal doesn't result
        // in stopAnimation. Release the renderer in either case.
        [NSDistributedNotificationCenter.defaultCenter addObserver:self selector:@selector(stopForDismissal:)
                                                              name:willStop object:nil];
    }
    return self;
}

- (void)dealloc {
    [NSNotificationCenter.defaultCenter removeObserver:self];
    [NSDistributedNotificationCenter.defaultCenter removeObserver:self];
}

- (void)startAnimation {
    [super startAnimation];
    if (self.player) return;
    self.retriedPlayback = NO;
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    config.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
    config.preferences.javaScriptCanOpenWindowsAutomatically = NO;
    WKWebView *web = [[WKWebView alloc] initWithFrame:self.bounds configuration:config];
    web.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    web.navigationDelegate = self;
    web.underPageBackgroundColor = NSColor.blackColor;
    self.player = web;
    [self addSubview:web];
    [self reloadPlayer];
}

- (void)artworkChanged:(NSNotification *)note { [self reloadPlayer]; }

- (void)reloadPlayer {
    if (!self.player) return;
    NSString *settings = self.savedLibrary.currentArtwork;
    NSString *html = [MCSWallArtwork playerInBundle:self.bundle settings:settings];
    if (html) [self.player loadHTMLString:html baseURL:nil];
}

- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action
 decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    BOOL local = webView == self.player && action.targetFrame.isMainFrame &&
        [action.request.URL.absoluteString isEqualToString:@"about:blank"];
    decisionHandler(local ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    if (self.player == webView && !self.retriedPlayback) {
        self.retriedPlayback = YES;
        [self reloadPlayer];
    }
}

- (void)stopForDismissal:(NSNotification *)note {
    if (self.player) [self stopAnimation];
}

- (void)stopAnimation {
    self.player.navigationDelegate = nil;
    [self.player stopLoading];
    [self.player removeFromSuperview];
    self.player = nil;
    [super stopAnimation];
}

- (BOOL)hasConfigureSheet { return YES; }

- (NSWindow *)configureSheet {
    if (self.panel) return self.panel;
    self.draft = self.savedLibrary;
    NSWindow *panel = [[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,490,292)
                                                styleMask:NSWindowStyleMaskTitled
                                                  backing:NSBackingStoreBuffered defer:NO];
    panel.title = @"Macintosh Studio";
    panel.releasedWhenClosed = NO;
    self.panel = panel;
    NSView *view = panel.contentView;
    NSTextField *title = [NSTextField labelWithString:@"Macintosh 壁纸工坊"];
    title.font = [NSFont boldSystemFontOfSize:17];
    title.frame = NSMakeRect(23,244,444,25);
    [view addSubview:title];
    NSTextField *help = [NSTextField wrappingLabelWithString:
        @"导入工坊导出的动态网页，可一次选择多个文件。\n从列表中选择要播放的作品，点「保存」应用所有更改。"];
    help.textColor = NSColor.secondaryLabelColor;
    help.frame = NSMakeRect(23,196,444,44);
    [view addSubview:help];

    NSTextField *label = [NSTextField labelWithString:@"当前作品"];
    label.frame = NSMakeRect(23,163,65,22);
    [view addSubview:label];
    self.chooser = [[NSPopUpButton alloc] initWithFrame:NSMakeRect(92,158,283,32) pullsDown:NO];
    self.chooser.target = self;
    self.chooser.action = @selector(selectArtwork:);
    self.chooser.cell.lineBreakMode = NSLineBreakByTruncatingMiddle;
    [self.chooser setAccessibilityLabel:@"当前作品"];
    [view addSubview:self.chooser];
    self.removeButton = [NSButton buttonWithTitle:@"移除" target:self action:@selector(removeArtwork:)];
    self.removeButton.frame = NSMakeRect(388,158,86,32);
    self.removeButton.toolTip = @"仅从屏保列表移除，不删除原文件";
    [view addSubview:self.removeButton];

    NSButton *choose = [NSButton buttonWithTitle:@"选择动态网页…" target:self action:@selector(choosePage:)];
    choose.frame = NSMakeRect(15,116,155,32);
    [view addSubview:choose];
    self.counter = [NSTextField labelWithString:@""];
    self.counter.frame = NSMakeRect(180,119,287,22);
    self.counter.textColor = NSColor.secondaryLabelColor;
    self.counter.alignment = NSTextAlignmentRight;
    [view addSubview:self.counter];
    self.status = [NSTextField wrappingLabelWithString:@""];
    self.status.frame = NSMakeRect(23,62,444,43);
    self.status.textColor = NSColor.secondaryLabelColor;
    [view addSubview:self.status];
    [self updateChooser];
    NSButton *restore = [NSButton buttonWithTitle:@"恢复默认" target:self action:@selector(restore:)];
    restore.frame = NSMakeRect(15,15,112,32);
    [view addSubview:restore];
    NSButton *cancel = [NSButton buttonWithTitle:@"取消" target:self action:@selector(cancel:)];
    cancel.keyEquivalent = @"\033";
    cancel.frame = NSMakeRect(306,15,82,32);
    [view addSubview:cancel];
    NSButton *save = [NSButton buttonWithTitle:@"保存" target:self action:@selector(save:)];
    save.keyEquivalent = @"\r";
    save.frame = NSMakeRect(391,15,82,32);
    [view addSubview:save];
    return panel;
}

- (void)updateChooser {
    [self.chooser removeAllItems];
    [self.chooser addItemsWithTitles:self.draft.names];
    [self.chooser selectItemAtIndex:self.draft.selection];
    self.chooser.toolTip = self.chooser.titleOfSelectedItem;
    self.removeButton.enabled = self.draft.selection > 0;
    self.counter.stringValue = [NSString stringWithFormat:@"已导入 %ld / 32 份", self.chooser.numberOfItems - 1];
}

- (void)selectArtwork:(id)sender {
    self.draft.selection = self.chooser.indexOfSelectedItem;
    self.chooser.toolTip = self.chooser.titleOfSelectedItem;
    self.removeButton.enabled = self.draft.selection > 0;
    self.status.textColor = NSColor.secondaryLabelColor;
    self.status.stringValue = @"点「保存」切换作品。";
}

- (void)removeArtwork:(id)sender {
    if (![self.draft removeSelection]) return;
    [self updateChooser];
    self.status.textColor = NSColor.secondaryLabelColor;
    self.status.stringValue = @"保存后将从列表中移除作品，原文件不受影响。点「取消」可放弃本次更改。";
}

- (void)choosePage:(id)sender {
    NSOpenPanel *picker = NSOpenPanel.openPanel;
    picker.allowedContentTypes = @[UTTypeHTML];
    picker.canChooseDirectories = NO;
    picker.allowsMultipleSelection = YES;
    picker.prompt = @"导入";
    [picker beginSheetModalForWindow:self.panel completionHandler:^(NSModalResponse response) {
        if (response != NSModalResponseOK || !self.panel) return;
        NSArray<NSURL *> *urls = picker.URLs;
        if (urls.count > 32) {
            self.status.textColor = NSColor.systemRedColor;
            self.status.stringValue = @"每次最多选择 32 份动态网页。";
            return;
        }
        NSUInteger imported = 0, renamed = 0, existing = 0, bad = 0, full = 0;
        for (NSURL *url in urls) @autoreleasepool {
            NSNumber *size = nil;
            [url getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
            NSString *settings = nil;
            if (url.isFileURL && size && size.unsignedLongLongValue <= 5 * 1024 * 1024) {
                NSString *page = [NSString stringWithContentsOfURL:url encoding:NSUTF8StringEncoding error:nil];
                if (page) settings = [MCSWallArtwork importPage:page bundle:self.bundle];
            }
            if (!settings) { bad++; continue; }
            switch ([self.draft addSettings:settings filename:url.lastPathComponent]) {
                case MCSWallAdded: imported++; break;
                case MCSWallRenamed: imported++; renamed++; break;
                case MCSWallExisting: existing++; break;
                case MCSWallFull: full++; break;
            }
        }
        [self updateChooser];
        NSMutableArray *notes = [NSMutableArray array];
        if (imported) [notes addObject:[NSString stringWithFormat:@"新增 %lu 份", imported]];
        if (renamed) [notes addObject:@"同名作品已加编号"];
        if (existing) [notes addObject:[NSString stringWithFormat:@"%lu 份已在列表中", existing]];
        if (bad) [notes addObject:[NSString stringWithFormat:@"%lu 份无效（限工坊 HTML、5 MB）", bad]];
        if (full) [notes addObject:[NSString stringWithFormat:@"%lu 份超过上限（32 份、1.5 MB）", full]];
        self.status.textColor = bad || full ? NSColor.systemRedColor : NSColor.secondaryLabelColor;
        self.status.stringValue = [notes componentsJoinedByString:@"。"];
    }];
}

- (void)restore:(id)sender {
    self.draft.selection = 0;
    [self updateChooser];
    self.status.textColor = NSColor.secondaryLabelColor;
    self.status.stringValue = @"点「保存」使用内置经典演示，保留已导入的作品。";
}

- (void)save:(id)sender {
    ScreenSaverDefaults *prefs = self.prefs;
    if (!prefs) {
        self.status.textColor = NSColor.systemRedColor;
        self.status.stringValue = @"暂时无法保存，请重新打开屏幕保护程序选项。";
        return;
    }
    NSData *snapshot = self.draft.snapshot;
    if (!snapshot) {
        self.status.textColor = NSColor.systemRedColor;
        self.status.stringValue = @"列表超出 1.5 MB 容量，请移除部分作品后再保存。";
        return;
    }
    // The entire selection and list are committed as one property. Clear
    // the previous format only after the new snapshot was synchronized.
    NSData *previous = [prefs dataForKey:libraryKey];
    [prefs setObject:snapshot forKey:libraryKey];
    if (![prefs synchronize]) {
        if (previous) [prefs setObject:previous forKey:libraryKey];
        else [prefs removeObjectForKey:libraryKey];
        self.status.textColor = NSColor.systemRedColor;
        self.status.stringValue = @"无法同步作品列表，请重试。";
        return;
    }
    [prefs removeObjectForKey:artKey];
    [prefs removeObjectForKey:nameKey];
    [prefs synchronize];
    [NSNotificationCenter.defaultCenter postNotificationName:artChanged object:nil];
    [self closePanel:NSModalResponseOK];
}

- (void)cancel:(id)sender { [self closePanel:NSModalResponseCancel]; }

- (void)closePanel:(NSModalResponse)response {
    NSWindow *panel = self.panel;
    if (panel.sheetParent) [panel.sheetParent endSheet:panel returnCode:response];
    else if (NSApp.modalWindow == panel) [NSApp stopModalWithCode:response];
    [panel orderOut:nil];
    self.panel = nil;
    self.draft = nil;
    self.chooser = nil;
    self.removeButton = nil;
    self.counter = nil;
    self.status = nil;
}

@end
